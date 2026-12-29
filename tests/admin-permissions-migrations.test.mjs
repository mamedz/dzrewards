// Execute delegated-permission migrations in isolated PostgreSQL (PGlite).
// These tests cover runtime behavior for migrations 08 and 16, and assert the
// final owner-only contract introduced by migration 18 after migration 17.
import test, { beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const OWNER = "759cc57e-4808-4513-9bbe-7d3772cd03a3";
const ADMIN = "33333333-3333-4333-8333-333333333333";
const USER = "44444444-4444-4444-8444-444444444444";
const read = (name) => readFile(new URL(`../supabase/migrations/${name}.sql`, import.meta.url), "utf8");

let db;
beforeEach(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users (
      id uuid primary key, email text, created_at timestamptz default now()
    );
    create function auth.uid() returns uuid language sql as
      $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create table public.dz_admin_users (
      user_id uuid primary key references auth.users(id), created_at timestamptz default now()
    );
    create table public.user_notifications (
      id bigint generated always as identity primary key,
      user_id uuid not null, title text not null, message text not null,
      notification_type text not null
    );
    insert into auth.users(id,email) values
      ('${OWNER}','owner@example.test'),('${ADMIN}','admin@example.test'),('${USER}','user@example.test');
    insert into public.dz_admin_users(user_id) values ('${OWNER}'),('${ADMIN}');
  `);
  await db.exec(await read("20261229100008_granular_admin_permissions"));
  await db.exec(await read("20261229100016_enforce_permission_dependencies"));
});
afterEach(() => db.close());

const as = (id) => db.query("select set_config('test.uid',$1,false)", [id]);
const setPermissions = (id, keys) => db.query(
  "select public.owner_set_admin_permissions($1,$2::text[])", [id, keys]
);

test("only the owner can grant permissions and ban_users requires view_users", async () => {
  await as(ADMIN);
  await assert.rejects(setPermissions(USER, ["view_users"]), /Owner access required/);
  await as(OWNER);
  await assert.rejects(setPermissions(ADMIN, ["ban_users"]), /requires view_users/);
  await setPermissions(ADMIN, ["view_users", "ban_users"]);
  const rows = (await db.query(
    "select permission_key from public.dz_admin_permissions where user_id=$1 order by permission_key",
    [ADMIN]
  )).rows;
  assert.deepEqual(rows.map((r) => r.permission_key), ["ban_users", "view_users"]);
});

test("financial grants are purged and cannot be re-granted by the final migration", async () => {
  await db.exec(`
    insert into public.dz_admin_permissions(user_id,permission_key,granted_by)
    values ('${ADMIN}','manage_credits','${OWNER}'),
           ('${ADMIN}','process_withdrawals','${OWNER}');
  `);
  await as(OWNER);
  await setPermissions(ADMIN, ["view_users"]);
  const rows = (await db.query(
    "select permission_key from public.dz_admin_permissions where user_id=$1",
    [ADMIN]
  )).rows;
  assert.deepEqual(rows.map((r) => r.permission_key), ["view_users"]);
  await assert.rejects(setPermissions(ADMIN, ["manage_credits"]), /Unknown permission keys/);
  await assert.rejects(setPermissions(ADMIN, ["process_withdrawals"]), /Unknown permission keys/);
});

test("targeted notifications require view_users but broadcast only requires manage_notifications", async () => {
  await as(OWNER);
  await setPermissions(ADMIN, ["manage_notifications"]);
  await as(ADMIN);
  await assert.rejects(
    db.query("select public.admin_send_notification('Hello','Message',array[$1::uuid])", [USER]),
    /Missing administrator permission: view_users/
  );
  const result = await db.query("select public.admin_send_notification('Hello','Message',null) as count");
  assert.equal(Number(result.rows[0].count), 3);
});

test("migration documentation includes the complete final feature sequence", async () => {
  const setup = await readFile(new URL("../supabase/SETUP.md", import.meta.url), "utf8");
  const ordered = [
    "20261229100000_admin_brand_identity",
    "20261229100001_site_design_settings",
    "20261229100002_page_layout_settings",
    "20261229100003_registration_profile_fields",
    "20261229100004_registration_profile_storage",
    "20261229100005_owner_community_moderation",
    "20261229100006_admin_offer_progress",
    "20261229100007_task_proof_modes",
    "20261229100008_granular_admin_permissions",
    "20261229100009_enforce_granular_admin_permissions",
    "20261229100010_enforce_design_and_community_permissions",
    "20261229100011_secure_financial_admin_actions",
    "20261229100012_harden_owner_admin_and_withdrawal_approval",
    "20261229100013_enforce_support_and_notification_permissions",
    "20261229100014_support_inbox_scoped_contacts",
    "20261229100015_require_user_view_for_selected_task_assignment",
    "20261229100016_enforce_permission_dependencies",
    "20261229100017_advertising_management",
    "20261229100018_keep_financial_permissions_owner_only"
  ];
  let previous = -1;
  for (const migration of ordered) {
    const index = setup.indexOf(migration);
    assert.ok(index > previous, `Missing or out-of-order migration: ${migration}`);
    previous = index;
  }
});

test("final migration 18 removes delegated financial permissions and retains ads", async () => {
  const sql = await read("20261229100018_keep_financial_permissions_owner_only");
  assert.match(sql, /'manage_ads'/);
  assert.doesNotMatch(sql, /'manage_registration'/);
  assert.match(sql, /'manage_credits','process_withdrawals'/);
  assert.match(sql, /delete from public\.dz_admin_permissions[\s\S]*'manage_credits','process_withdrawals'/i);
  assert.match(sql, /auth\.uid\(\) is distinct from '[0-9a-f-]+'::uuid/i);
});
