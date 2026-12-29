// Applies the migrations in the order supabase/SETUP.md documents, in an
// in-memory Postgres, and checks the withdrawal ledger. No network is used.
import test, { after, before, describe } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const USER = "11111111-1111-4111-8111-111111111111";
const ADMIN = "33333333-3333-4333-8333-333333333333";
const FRACTIONAL = "202612250001_fractional_offerwall_points.sql";
const REFERRAL_GATE = "202612270002_referral_commission_and_withdrawal_gate.sql";
const HOLD = "20261224_withdrawal_hold_refund.sql";

const read = (path) => readFile(new URL(`../supabase/${path}`, import.meta.url), "utf8");
const setup = await read("SETUP.md");

// The numbered migration list under a "## heading" of SETUP.md, in order.
function listed(heading) {
  const section = setup.split(/^## /m).find((part) => part.startsWith(heading));
  return [...section.matchAll(/^\d+\. `migrations\/([^`]+)`/gm)].map((match) => match[1]);
}
const required = listed("Required order");
const optional = listed("Optional development-only test controls");
const holdIndex = required.indexOf(HOLD);

const ORDERS = {
  "required migrations only": required,
  "required, then optional test controls": [...required, ...optional],
  "test controls applied twice": [...required, ...optional, ...optional],
  "test controls before the hold migration": [
    ...required.slice(0, holdIndex), ...optional, ...required.slice(holdIndex)
  ]
};

async function createDatabase(files) {
  const db = new PGlite();
  // Minimal stand-ins for the Supabase objects that predate these migrations.
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    -- Minimal Supabase Storage catalog required by migrations that create
    -- bucket policies. This is an isolated in-memory test fixture only.
    create schema storage;
    create table storage.buckets (
      id text primary key, name text not null, public boolean not null default false,
      file_size_limit bigint, allowed_mime_types text[]
    );
    create table storage.objects (
      id uuid primary key default gen_random_uuid(), bucket_id text,
      name text, owner uuid, created_at timestamptz default now()
    );
    alter table storage.objects enable row level security;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb, created_at timestamptz default now());
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create table public.profiles (id uuid primary key, username text, full_name text, phone text);
    create table public.wallets (user_id uuid primary key, points bigint not null default 0, updated_at timestamptz default now());
    create table public.wallet_transactions (
      id bigint generated always as identity, user_id uuid not null, transaction_type text not null,
      amount integer not null, description text, reference_id text, created_at timestamptz default now());
    create view public.wallet_balances as select user_id, 0 as balance from public.wallet_transactions;
    insert into auth.users(id) values ('${USER}'), ('${ADMIN}');
    insert into public.wallets(user_id, points) values ('${USER}', 840), ('${ADMIN}', 0);
  `);
  for (const file of files) {
    if (file === FRACTIONAL) {
      // A credit issued under the old 100% policy, before fractional support.
      await db.exec(`
        insert into offerwall_postbacks(transaction_id, status, user_id, amount) values ('old', 'credited', '${USER}', 840);
        insert into wallet_transactions(user_id, transaction_type, amount, description, reference_id)
          values ('${USER}', 'credit', 840, 'Offerwall: Old', 'offerwall:old');
      `);
    }
    await db.exec(await read(`migrations/${file}`));
  }
  await db.exec(`
    insert into auth.users(id, raw_user_meta_data) values
      ('44444444-4444-4444-8444-444444444441', '{"username":"ref_test_1"}'),
      ('44444444-4444-4444-8444-444444444442', '{"username":"ref_test_2"}'),
      ('44444444-4444-4444-8444-444444444443', '{"username":"ref_test_3"}'),
      ('44444444-4444-4444-8444-444444444444', '{"username":"ref_test_4"}'),
      ('44444444-4444-4444-8444-444444444445', '{"username":"ref_test_5"}'),
      ('55555555-5555-4555-8555-555555555551', '{"username":"admin_ref_1"}'),
      ('55555555-5555-4555-8555-555555555552', '{"username":"admin_ref_2"}'),
      ('55555555-5555-4555-8555-555555555553', '{"username":"admin_ref_3"}'),
      ('55555555-5555-4555-8555-555555555554', '{"username":"admin_ref_4"}'),
      ('55555555-5555-4555-8555-555555555555', '{"username":"admin_ref_5"}');
    insert into public.referrals(referrer_user_id, referred_user_id, referral_code, status, qualified_at)
    select '${USER}', id, 'TESTCODE', 'qualified', now()
    from auth.users where id::text like '44444444-4444-4444-8444-44444444444%';
    insert into public.referrals(referrer_user_id, referred_user_id, referral_code, status, qualified_at)
    select '${ADMIN}', id, 'ADMINTEST', 'qualified', now()
    from auth.users where id::text like '55555555-5555-4555-8555-55555555555%';
    insert into dz_admin_users(user_id) values ('${ADMIN}');
  `);
  return db;
}

const definitions = async (db) => (await db.query(`
  select pg_get_functiondef('public.request_withdrawal(bigint,text,text)'::regprocedure) as request,
         pg_get_functiondef('public.admin_process_withdrawal(uuid,text,text)'::regprocedure) as process
`)).rows[0];

test("SETUP.md lists the hold migration, then the fractional one, and both test controls", () => {
  assert.ok(holdIndex > 0);
  assert.ok(required.indexOf(FRACTIONAL) > holdIndex);
  assert.deepEqual(optional, ["20261224_test_credits.sql", "20261224_safe_test_controls.sql"]);
});

for (const [name, files] of Object.entries(ORDERS)) {
  describe(name, () => {
    let db;
    before(async () => { db = await createDatabase(files); });
    after(() => db.close());

    // Each scenario runs in a transaction that is rolled back afterwards.
    const scenario = (title, run) => test(title, async () => {
      await db.exec("begin");
      try { await run(); } finally { await db.exec("rollback"); }
    });
    const as = (user) => db.query("select set_config('test.uid', $1, false)", [user]);
    const withdraw = async (points) => {
      await as(USER);
      return (await db.query("select request_withdrawal($1, 'baridimob', 'account 123') as id", [points])).rows[0].id;
    };
    const decide = async (id, status) => {
      await as(ADMIN);
      await db.query("select admin_process_withdrawal($1, $2)", [id, status]);
    };
    // A failed statement aborts the transaction, so contain it in a savepoint.
    const refused = async (run, message) => {
      await db.exec("savepoint attempt");
      await assert.rejects(run, message);
      await db.exec("rollback to savepoint attempt");
    };
    const entries = async (id) => (await db.query(
      "select transaction_type, amount::float8 as amount, description from wallet_transactions where description like '%' || $1 order by id", [id]
    )).rows.map((row) => `${row.transaction_type} ${row.amount} ${row.description.replace(` - request ${id}`, "")}`);
    const balance = async () => Number((await db.query(
      "select balance from wallet_balances where user_id = $1", [USER])).rows[0].balance);

    test("ends with the canonical hold-aware functions", async () => {
      const actual = await definitions(db);
      const holdFile = await read(`migrations/${HOLD}`);
      const referralGateFile = await read(`migrations/${REFERRAL_GATE}`);
      const body = (sql, fn) => {
        const definition = sql.split(`function public.${fn}(`)[1];
        const match = definition?.match(/\bas\s+(\$[a-z_]*\$)([\s\S]*?)\1/i);
        assert.ok(match, `Could not extract function body for ${fn}`);
        return match[2].trim();
      };
      const actualBody = (definition) => {
        const match = definition.match(/\bas\s+(\$[a-z_]*\$)([\s\S]*?)\1/i);
        assert.ok(match, "Could not extract PostgreSQL function body");
        return match[2].trim();
      };
      assert.equal(actualBody(actual.process), body(holdFile, "admin_process_withdrawal"));
      assert.equal(actualBody(actual.request), body(referralGateFile, "request_withdrawal"));
    });

    scenario("withdrawal is blocked until five referrals qualify", async () => {
      await db.query("delete from public.referrals where referrer_user_id = $1", [USER]);
      await refused(() => withdraw(1), /Five qualified referrals are required/);
      assert.equal(await balance(), 840);
    });

    scenario("creating a withdrawal records one hold debit only", async () => {
      const id = await withdraw(400);
      assert.deepEqual(await entries(id), ["debit 400 Withdrawal hold"]);
      assert.equal(await balance(), 440);
    });

    scenario("rejecting refunds exactly once, even if processed again", async () => {
      const id = await withdraw(400);
      await decide(id, "rejected");
      const expected = ["debit 400 Withdrawal hold", "credit 400 Withdrawal refund"];
      assert.deepEqual(await entries(id), expected);
      await refused(() => decide(id, "rejected"), /already closed/);
      // Even a reopened request must not be refunded a second time.
      await db.query("update withdrawal_requests set status = 'pending' where id = $1", [id]);
      await decide(id, "rejected");
      assert.deepEqual(await entries(id), expected);
      assert.equal(await balance(), 840);
    });

    scenario("rejecting after approval also refunds once", async () => {
      const id = await withdraw(400);
      await decide(id, "approved");
      await decide(id, "rejected");
      assert.deepEqual(await entries(id), ["debit 400 Withdrawal hold", "credit 400 Withdrawal refund"]);
      assert.equal(await balance(), 840);
    });

    scenario("paying a held request adds no second debit", async () => {
      const id = await withdraw(400);
      await decide(id, "approved");
      await decide(id, "paid");
      await refused(() => decide(id, "paid"), /already closed/);
      assert.deepEqual(await entries(id), ["debit 400 Withdrawal hold"]);
      assert.equal(await balance(), 440);
    });

    const legacyRequest = async () => (await db.query(
      `insert into withdrawal_requests(user_id, amount_points, payout_method, payout_details)
       values ($1, 400, 'baridimob', 'account 123') returning id`, [USER])).rows[0].id;

    scenario("paying a legacy request without a hold debits once", async () => {
      const id = await legacyRequest();
      await decide(id, "approved");
      assert.deepEqual(await entries(id), []);
      await decide(id, "paid");
      await refused(() => decide(id, "paid"), /already closed/);
      assert.deepEqual(await entries(id), ["debit 400 Withdrawal payout"]);
      assert.equal(await balance(), 440);
    });

    scenario("rejecting a legacy request without a hold refunds nothing", async () => {
      const id = await legacyRequest();
      await decide(id, "rejected");
      assert.deepEqual(await entries(id), []);
      assert.equal(await balance(), 840);
    });

    scenario("old and new Offerwall credits reverse exactly once", async () => {
      const postback = async (tx, status, amount) => (await db.query(
        "select process_offerwall_postback($1, $2, $3, $4, 'Offer')->>'result' as result", [USER, tx, status, amount]
      )).rows[0].result;
      assert.equal(await postback("new", "credited", "336"), "credited");
      assert.equal(await balance(), 840 + 336);
      // The amounts sent with a reversal differ from the credits on purpose.
      assert.equal(await postback("new", "reversed", "999.5"), "reversed");
      assert.equal(await postback("new", "reversed", "999.5"), "duplicate");
      assert.equal(await balance(), 840);
      assert.equal(await postback("old", "reversed", "1"), "reversed");
      assert.equal(await postback("old", "reversed", "1"), "duplicate");
      assert.equal(await balance(), 0);
    });

    if (files.includes(optional[0])) {
      scenario("test controls still work and stay non-withdrawable", async () => {
        await as(ADMIN);
        await db.query("select admin_add_test_credit($1)", [ADMIN]);
        await refused(() => db.query("select admin_add_test_credit($1)", [ADMIN]), /already issued/);
        await refused(
          () => db.query("select request_withdrawal(1, 'baridimob', 'account 123')"), /Insufficient available balance/);
        const { id } = (await db.query("select admin_create_test_baridimob_request() as id")).rows[0];
        await decide(id, "approved");
        await refused(() => decide(id, "paid"), /Test requests cannot be marked as paid/);
        await decide(id, "rejected");
        assert.deepEqual(await entries(id), []);
      });
    }
  });
}
