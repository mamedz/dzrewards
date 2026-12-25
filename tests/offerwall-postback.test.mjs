// Runs the real handler against the real migration SQL in an in-memory Postgres.
// The partner API and notifications are stubbed; nothing here uses the network.
import test, { beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { processPostback } from "../lib/offerwall-postback.js";

const SECRET = "test-secret";
const USER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

let db, conversions, apiStatus, notifications, apiCalls;

const migration = (name) => readFile(new URL(`../supabase/migrations/${name}.sql`, import.meta.url), "utf8");
const rows = async (sql, args) => (await db.query(sql, args)).rows;
const ledger = () => rows("select transaction_type as type, amount::text, reference_id as ref from wallet_transactions order by id");
const balance = async (user = USER) => Number((await rows("select balance from wallet_balances where user_id = $1", [user]))[0]?.balance ?? 0);
const walletPoints = async () => Number((await rows("select points from wallets where user_id = $1", [USER]))[0].points);

beforeEach(async (t) => {
  t.mock.method(console, "error", () => {});
  t.mock.method(console, "warn", () => {});
  conversions = {};
  apiStatus = 200;
  apiCalls = 0;
  notifications = [];
  db = new PGlite();
  // Minimal stand-ins for the Supabase objects that predate these migrations.
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users (id uuid primary key, email text, created_at timestamptz default now());
    create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create table public.wallets (user_id uuid primary key, points bigint not null default 0, updated_at timestamptz default now());
    create table public.wallet_transactions (
      id bigint generated always as identity, user_id uuid not null, transaction_type text not null,
      amount integer not null, description text, reference_id text, created_at timestamptz default now());
    create view public.wallet_balances as select user_id, 0 as balance from public.wallet_transactions;
    insert into auth.users(id) values ('${USER}'), ('${OTHER}');
    insert into public.wallets(user_id, points) values ('${USER}', 840);
  `);
  for (const name of [
    "20261224_withdrawals", "20261224_admin_withdrawals", "20261224_withdrawal_hold_refund",
    "202612240001_offerwall_postbacks"
  ]) await db.exec(await migration(name));
  // A credit issued under the old 100% policy, before fractional support.
  await db.exec(`
    insert into offerwall_postbacks(transaction_id, status, user_id, amount) values ('old', 'credited', '${USER}', 840);
    insert into wallet_transactions(user_id, transaction_type, amount, description, reference_id)
      values ('${USER}', 'credit', 840, 'Offerwall: Old', 'offerwall:old');
  `);
  await db.exec(await migration("202612250001_fractional_offerwall_points"));
});
afterEach(() => db.close());

function convert(transactionId, payoutUsd, extra = {}) {
  conversions[transactionId] = { transactionId, userId: USER, payoutUsd, status: "credited", ...extra };
}

function send({ tx = "tx1", amount = "840", user = USER, status = "credited", signature, ...extra } = {}) {
  const params = new URLSearchParams({
    userId: user, transactionId: tx, currencyAmount: amount, status,
    signature: signature ?? createHmac("sha256", SECRET).update(`${user}:${tx}:${amount}`).digest("hex"),
    ...extra
  });
  return processPostback(params, {
    publicKey: "a".repeat(32),
    secret: SECRET,
    fetch: async (url, options) => {
      apiCalls += 1;
      assert.equal(options.headers["X-Api-Key"], SECRET);
      const found = conversions[url.searchParams.get("transactionId")];
      return Response.json({ success: true, data: { conversions: found ? [found] : [], pagination: {} } }, { status: apiStatus });
    },
    rpc: async (name, args) => {
      if (name === "create_task_completed_notification") {
        notifications.push(args);
        return { error: null };
      }
      try {
        const [row] = await rows(
          "select process_offerwall_postback($1, $2, $3, $4, $5) as data",
          [args.p_user_id, args.p_transaction_id, args.p_status, args.p_amount, args.p_offer_name]
        );
        return { data: row.data, error: null };
      } catch (error) {
        return { data: null, error };
      }
    }
  });
}

test("payoutUsd 0.084 credits 336 points, not currencyAmount, and leaves history alone", async () => {
  const before = await ledger();
  convert("tx1", 0.084);
  assert.equal((await send()).status, 200);
  const after = await ledger();
  assert.deepEqual(after.slice(0, before.length), before);
  assert.deepEqual(after.slice(before.length), [{ type: "credit", amount: "336.0000", ref: "offerwall:tx1" }]);
  assert.equal(await balance(), 840 + 336);
  assert.equal(await walletPoints(), 840 + 336);
  assert.equal(notifications.length, 1);
});

test("ignores the unsigned payoutUsd in the callback", async () => {
  convert("tx1", 0.084);
  assert.equal((await send({ payoutUsd: "999" })).status, 200);
  assert.equal(await balance(), 840 + 336);
});

test("retries and simultaneous deliveries credit once", async () => {
  convert("tx1", 0.084);
  const replies = await Promise.all([send(), send(), send()]);
  replies.push(await send());
  assert.ok(replies.every((reply) => reply.status === 200));
  assert.equal(await balance(), 840 + 336);
  assert.equal(notifications.length, 1);
});

test("a retry of an old credit does not re-credit or re-price it", async () => {
  convert("old", 0.084);
  assert.equal((await send({ tx: "old" })).status, 200);
  assert.equal(await balance(), 840);
  assert.equal(notifications.length, 0);
});

test("zero payout credits nothing", async () => {
  convert("tx1", 0);
  assert.equal((await send()).status, 200);
  convert("tx2", 0);
  assert.equal((await send({ tx: "tx2", amount: "0" })).status, 200);
  assert.equal((await ledger()).length, 1);
  assert.equal(notifications.length, 0);
});

test("invalid or negative payout is refused without a credit", async () => {
  for (const payout of [-0.084, "-0.084", "abc", null, undefined, "NaN"]) {
    convert("tx1", payout);
    assert.equal((await send()).status, 422, `payoutUsd ${payout}`);
  }
  assert.equal((await ledger()).length, 1);
});

test("unverifiable conversions ask for a retry and then credit once", async () => {
  assert.equal((await send()).status, 503); // unknown to the partner
  convert("tx1", 0.084, { status: "pending" });
  assert.equal((await send()).status, 503);
  convert("tx1", 0.084);
  apiStatus = 401;
  assert.equal((await send()).status, 503);
  assert.equal(await balance(), 840);
  apiStatus = 200;
  assert.equal((await send()).status, 200);
  assert.equal(await balance(), 840 + 336);
});

test("does not credit another user's or an already reversed conversion", async () => {
  convert("tx1", 0.084, { userId: OTHER });
  assert.equal((await send()).status, 409);
  convert("tx1", 0.084, { status: "reversed" });
  assert.equal((await send()).status, 200);
  assert.equal((await ledger()).length, 1);
});

test("forged, test and malformed callbacks never reach the partner or the wallet", async () => {
  convert("tx1", 0.084);
  assert.equal((await send({ signature: "0".repeat(64) })).status, 403);
  assert.equal((await send({ test: "1" })).status, 200);
  assert.equal((await send({ amount: "-840" })).status, 400);
  assert.equal((await send({ amount: "840", status: "reversed" })).status, 400);
  assert.equal((await send({ amount: "abc" })).status, 400);
  assert.equal(apiCalls, 0);
  assert.equal((await ledger()).length, 1);
});

test("reversal debits exactly the stored points, once, without a lookup", async () => {
  convert("tx1", 0.084);
  await send();
  apiCalls = 0;
  // A different magnitude from the credit proves nothing is recalculated.
  for (let i = 0; i < 2; i += 1) {
    assert.equal((await send({ amount: "-999.5", status: "reversed", payoutUsd: "-5" })).status, 200);
  }
  assert.equal(apiCalls, 0);
  assert.deepEqual((await ledger()).at(-1), { type: "debit", amount: "336.0000", ref: "offerwall-reversal:tx1" });
  assert.equal(await balance(), 840);
  assert.equal(await walletPoints(), 840);
  assert.equal(notifications.length, 1);
});

test("reversing an old-policy credit debits its original 840 points", async () => {
  assert.equal((await send({ tx: "old", amount: "-840", status: "reversed" })).status, 200);
  assert.deepEqual((await ledger()).at(-1), { type: "debit", amount: "840.0000", ref: "offerwall-reversal:old" });
  assert.equal(await balance(), 0);
});

test("a reversal that arrives before its credit is retried", async () => {
  assert.equal((await send({ amount: "-840", status: "reversed" })).status, 409);
  assert.equal((await ledger()).length, 1);
});

test("credited points can be withdrawn in full and not beyond", async () => {
  convert("tx1", 0.084);
  await send();
  await db.exec(`set test.uid = '${USER}'`);
  const withdraw = (points) => db.query("select request_withdrawal($1, 'baridimob', 'account 123')", [points]);
  await assert.rejects(withdraw(1177), /Insufficient available balance/);
  await withdraw(1176);
  assert.equal(await balance(), 0);
});
