// Tries to break the rules for properties, photos and photo storage (migration 003).
import test from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, asUser, ALICE, BOB, CAROL } from "./testDatabase.js";

const onboard = (name, tenant, advertiser, type = null) =>
  `select public.complete_onboarding('${name}', ${tenant}, ${advertiser}, ${type ? `'${type}'` : "null"}, null)`;

// Alice and Bob are advertisers, Carol is only a tenant.
async function databaseWithPeople() {
  const db = await freshDatabase();
  await asUser(db, ALICE, onboard("Alem Tadesse", false, true, "owner"));
  await asUser(db, BOB, onboard("Bekele Alemu", false, true, "agent"));
  await asUser(db, CAROL, onboard("Chaltu Bekele", true, false));
  return db;
}

const propertySql = (owner, overrides = {}) => {
  const p = {
    title: "Two bedroom apartment near Bole", description: "Bright apartment, second floor, with parking and water tank.",
    property_type: "apartment", city: "Addis Ababa", neighborhood: "Bole",
    monthly_rent_etb: 25000, bedrooms: 2, bathrooms: 1, ...overrides,
  };
  const cols = ["advertiser_id", ...Object.keys(p)];
  const vals = [`'${owner}'`, ...Object.values(p).map((v) => (typeof v === "number" ? v : `'${v}'`))];
  return `insert into public.properties (${cols.join(", ")}) values (${vals.join(", ")}) returning id`;
};

async function addProperty(db, owner, overrides) {
  const { rows } = await asUser(db, owner, propertySql(owner, overrides));
  return rows[0].id;
}

const photoSql = (owner, propertyId, n, order = n) =>
  `insert into public.property_photos (property_id, storage_path, sort_order)
   values ('${propertyId}', '${owner}/${propertyId}/photo-${n}.jpg', ${order})`;

test("an advertiser can add a property, and it starts as a draft, unverified", async () => {
  const db = await databaseWithPeople();
  const id = await addProperty(db, ALICE);
  const { rows } = await asUser(db, ALICE, `select listing_status, availability_status, verification_status from public.properties where id = '${id}'`);
  assert.deepEqual(rows[0], { listing_status: "draft", availability_status: "available", verification_status: "unverified" });
});

test("someone who is only a tenant cannot add a property", async () => {
  const db = await databaseWithPeople();
  await assert.rejects(asUser(db, CAROL, propertySql(CAROL)), /row-level security/);
});

test("nobody can add a property in someone else's name", async () => {
  const db = await databaseWithPeople();
  await assert.rejects(asUser(db, ALICE, propertySql(BOB)), /row-level security/);
});

test("an advertiser cannot publish, verify or change status by writing directly", async () => {
  const db = await databaseWithPeople();
  await assert.rejects(asUser(db, ALICE, propertySql(ALICE).replace("returning id", "").replace("(advertiser_id,", "(listing_status, advertiser_id,").replace("values (", "values ('active', ")), /permission denied/);
  await assert.rejects(asUser(db, ALICE, propertySql(ALICE).replace("returning id", "").replace("(advertiser_id,", "(verification_status, advertiser_id,").replace("values (", "values ('verified', ")), /permission denied/);
  const id = await addProperty(db, ALICE);
  await assert.rejects(asUser(db, ALICE, `update public.properties set listing_status = 'active' where id = '${id}'`), /permission denied/);
});

test("bad values are rejected by the database", async () => {
  const db = await databaseWithPeople();
  await assert.rejects(asUser(db, ALICE, propertySql(ALICE, { monthly_rent_etb: 0 })), /check constraint/);
  await assert.rejects(asUser(db, ALICE, propertySql(ALICE, { monthly_rent_etb: -5 })), /check constraint/);
  await assert.rejects(asUser(db, ALICE, propertySql(ALICE, { bedrooms: 50 })), /check constraint/);
  await assert.rejects(asUser(db, ALICE, propertySql(ALICE, { property_type: "castle" })), /check constraint/);
  await assert.rejects(asUser(db, ALICE, propertySql(ALICE, { title: "Hi" })), /check constraint/);
  await assert.rejects(asUser(db, ALICE, propertySql(ALICE, { description: "Too short" })), /check constraint/);
});

test("an advertiser only sees their own properties", async () => {
  const db = await databaseWithPeople();
  await addProperty(db, ALICE);
  await addProperty(db, BOB);
  const seen = await asUser(db, ALICE, "select advertiser_id from public.properties");
  assert.deepEqual(seen.rows.map((r) => r.advertiser_id), [ALICE]);
  const carol = await asUser(db, CAROL, "select * from public.properties");
  assert.equal(carol.rows.length, 0);
});

test("photos: own property and own folder are accepted", async () => {
  const db = await databaseWithPeople();
  const id = await addProperty(db, ALICE);
  await asUser(db, ALICE, photoSql(ALICE, id, 1));
  const { rows } = await asUser(db, ALICE, "select count(*)::int as n from public.property_photos");
  assert.equal(rows[0].n, 1);
});

test("photos: cannot be attached to someone else's property", async () => {
  const db = await databaseWithPeople();
  const aliceProperty = await addProperty(db, ALICE);
  await assert.rejects(asUser(db, BOB, photoSql(BOB, aliceProperty, 1)), /row-level security/);
});

test("photos: the file path must be inside the user's own property folder", async () => {
  const db = await databaseWithPeople();
  const id = await addProperty(db, ALICE);
  const otherFolder = `insert into public.property_photos (property_id, storage_path, sort_order) values ('${id}', '${BOB}/${id}/x.jpg', 0)`;
  const otherProperty = `insert into public.property_photos (property_id, storage_path, sort_order) values ('${id}', '${ALICE}/some-other-id/x.jpg', 0)`;
  await assert.rejects(asUser(db, ALICE, otherFolder), /row-level security/);
  await assert.rejects(asUser(db, ALICE, otherProperty), /row-level security/);
});

test("photos: at most 10 per property", async () => {
  const db = await databaseWithPeople();
  const id = await addProperty(db, ALICE);
  for (let n = 0; n < 10; n++) await asUser(db, ALICE, photoSql(ALICE, id, n, n));
  await assert.rejects(asUser(db, ALICE, photoSql(ALICE, id, 11, 0)), /row-level security/);
});

test("publishing needs 3 photos, then works once", async () => {
  const db = await databaseWithPeople();
  const id = await addProperty(db, ALICE);
  await asUser(db, ALICE, photoSql(ALICE, id, 1));
  await asUser(db, ALICE, photoSql(ALICE, id, 2));
  await assert.rejects(asUser(db, ALICE, `select public.publish_property('${id}')`), /identity must be verified/);
  await db.exec(`update public.advertiser_profiles set verification_status = 'verified' where user_id = '${ALICE}'`);
  await assert.rejects(asUser(db, ALICE, `select public.publish_property('${id}')`), /between 3 and 10 photos \(it has 2\)/);
  await asUser(db, ALICE, photoSql(ALICE, id, 3));
  await asUser(db, ALICE, `select public.publish_property('${id}')`);
  const { rows } = await asUser(db, ALICE, `select listing_status from public.properties where id = '${id}'`);
  assert.equal(rows[0].listing_status, "active");
  await assert.rejects(asUser(db, ALICE, `select public.publish_property('${id}')`), /already published/);
});

test("nobody else can publish your property, and logged-out users cannot call it", async () => {
  const db = await databaseWithPeople();
  const id = await addProperty(db, ALICE);
  for (let n = 1; n <= 3; n++) await asUser(db, ALICE, photoSql(ALICE, id, n));
  await assert.rejects(asUser(db, BOB, `select public.publish_property('${id}')`), /not found/);
  await assert.rejects(asUser(db, null, `select public.publish_property('${id}')`, "anon"), /permission denied/);
});

test("storage: advertisers upload only into their own folder; tenants cannot upload", async () => {
  const db = await databaseWithPeople();
  const put = (path) => `insert into storage.objects (bucket_id, name) values ('property-photos', '${path}')`;
  await asUser(db, ALICE, put(`${ALICE}/p1/a.jpg`));
  await assert.rejects(asUser(db, ALICE, put(`${BOB}/p1/a.jpg`)), /row-level security/);
  await assert.rejects(asUser(db, CAROL, put(`${CAROL}/p1/a.jpg`)), /row-level security/);
  await assert.rejects(asUser(db, ALICE, `insert into storage.objects (bucket_id, name) values ('other-bucket', '${ALICE}/a.jpg')`), /row-level security/);
});

test("storage: the bucket exists, is limited to 5 MB and to image types", async () => {
  const db = await databaseWithPeople();
  const { rows } = await db.query("select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'property-photos'");
  assert.deepEqual(rows[0], { public: true, file_size_limit: 5242880, allowed_mime_types: ["image/jpeg", "image/png", "image/webp"] });
});
