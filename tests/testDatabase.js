// Shared set-up for the database security tests.
// Starts a real Postgres inside Node (PGlite), fakes the few things Supabase
// normally provides (login tables, storage tables, roles), then runs OUR migrations.
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

export const ALICE = "11111111-1111-1111-1111-111111111111";
export const BOB = "22222222-2222-2222-2222-222222222222";
export const CAROL = "33333333-3333-3333-3333-333333333333";

const migrationFiles = [
  "001_create_profiles_roles_and_onboarding.sql",
  "002_backfill_profiles_and_harden_onboarding.sql",
  "003_create_properties_and_photos.sql",
  "004_allow_browsing_published_properties.sql",
  "005_landlord_verification.sql",
  "011_require_verified_advertisers_for_public_listings.sql",
  "012_monitored_property_chat.sql",
];

export function readMigration(fileName) {
  return readFileSync(new URL(`../database/${fileName}`, import.meta.url), "utf8");
}

export async function freshDatabase() {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin;

    create schema auth;
    create table auth.users (id uuid primary key, phone text);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;

    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean,
                                  file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(),
                                  bucket_id text, name text);
    create function storage.foldername(name text) returns text[] language sql immutable
      as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
    alter table storage.objects enable row level security;

    grant usage on schema auth, storage, public to anon, authenticated;
    grant select, insert, delete on storage.objects to authenticated;
  `);
  for (const file of migrationFiles) await db.exec(readMigration(file));
  await db.exec(`insert into auth.users values
    ('${ALICE}', '251911111111'), ('${BOB}', '251922222222'), ('${CAROL}', '251933333333')`);
  return db;
}

// Run a query as a logged-in user (or as nobody, with uid = null)
export async function asUser(db, uid, sql, role = "authenticated") {
  await db.exec(`set role ${role}; set test.uid = '${uid ?? ""}'`);
  try { return await db.query(sql); }
  finally { await db.exec("reset role"); }
}
