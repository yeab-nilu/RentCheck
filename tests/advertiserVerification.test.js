import test from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, asUser, ALICE, BOB } from "./testDatabase.js";

const onboard = (name, type) =>
  `select public.complete_onboarding('${name}', false, true, '${type}', null)`;

async function databaseWithAdvertisers() {
  const db = await freshDatabase();
  await asUser(db, ALICE, onboard("Alem Tadesse", "owner"));
  await asUser(db, BOB, onboard("Bekele Alemu", "agent"));
  return db;
}

async function createVerificationRequest(db) {
  const requestId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const identityPath = `${ALICE}/${requestId}/identity-id.jpg`;
  const authorizationPath = `${ALICE}/${requestId}/authorization-proof.jpg`;

  await asUser(db, ALICE, `
    insert into storage.objects (bucket_id, name) values
      ('verification-documents', '${identityPath}'),
      ('verification-documents', '${authorizationPath}')
  `);
  await asUser(db, ALICE, `
    select public.submit_advertiser_verification(
      '${requestId}', 'Alem Tadesse', 'national_id',
      '${identityPath}', '${authorizationPath}'
    )
  `);
  return requestId;
}

async function createProperty(db) {
  const { rows } = await asUser(db, ALICE, `
    insert into public.properties (
      advertiser_id, title, description, property_type, city, neighborhood,
      monthly_rent_etb, bedrooms, bathrooms
    ) values (
      '${ALICE}', 'Apartment near Bole', 'Bright apartment with parking and water.',
      'apartment', 'Addis Ababa', 'Bole', 25000, 2, 1
    ) returning id
  `);
  const propertyId = rows[0].id;

  for (let order = 0; order < 3; order++) {
    await asUser(db, ALICE, `
      insert into public.property_photos (property_id, storage_path, sort_order)
      values ('${propertyId}', '${ALICE}/${propertyId}/photo-${order}.jpg', ${order})
    `);
  }
  return propertyId;
}

test("pending advertiser verification requests are visible to admins", async () => {
  const db = await databaseWithAdvertisers();
  const requestId = await createVerificationRequest(db);

  const ownRequest = await asUser(db, ALICE, `
    select id, status from public.advertiser_verification_requests
  `);
  assert.deepEqual(ownRequest.rows, [{ id: requestId, status: "pending" }]);

  const otherAdvertiser = await asUser(db, BOB, `
    select id from public.advertiser_verification_requests
  `);
  assert.equal(otherAdvertiser.rows.length, 0);

  await db.exec(`insert into public.user_roles (user_id, role) values ('${BOB}', 'admin')`);
  const adminQueue = await asUser(db, BOB, `
    select id, status from public.advertiser_verification_requests where status = 'pending'
  `);
  assert.deepEqual(adminQueue.rows, [{ id: requestId, status: "pending" }]);
  const adminEvidence = await asUser(db, BOB, `
    select name from storage.objects where bucket_id = 'verification-documents'
  `);
  assert.equal(adminEvidence.rows.length, 2);

  await asUser(db, BOB, `
    select public.review_advertiser_verification('${requestId}', 'approved', 'Documents reviewed.')
  `);
  const { rows: profileRows } = await asUser(db, ALICE, `
    select verification_status from public.advertiser_profiles where user_id = '${ALICE}'
  `);
  assert.equal(profileRows[0].verification_status, "verified");
});

test("only verified advertiser identities can publish or expose listings", async () => {
  const db = await databaseWithAdvertisers();
  const propertyId = await createProperty(db);

  await assert.rejects(
    asUser(db, ALICE, `select public.publish_property('${propertyId}')`),
    /identity must be verified/
  );
  const hiddenPending = await asUser(db, null, "select id from public.properties", "anon");
  assert.equal(hiddenPending.rows.length, 0);

  await db.exec(`
    update public.advertiser_profiles
       set verification_status = 'verified'
     where user_id = '${ALICE}'
  `);
  await asUser(db, ALICE, `select public.publish_property('${propertyId}')`);

  const publicListing = await asUser(db, null, "select id from public.properties", "anon");
  assert.deepEqual(publicListing.rows, [{ id: propertyId }]);

  await db.exec(`
    update public.advertiser_profiles
       set verification_status = 'rejected'
     where user_id = '${ALICE}'
  `);
  const hiddenAfterRevocation = await asUser(db, null, "select id from public.properties", "anon");
  assert.equal(hiddenAfterRevocation.rows.length, 0);
});

test("price insights only use listings from verified advertiser accounts", async () => {
  const db = await databaseWithAdvertisers();
  const insertActiveProperty = async (advertiserId, title, rent) => {
    const { rows } = await db.query(`
      insert into public.properties (
        advertiser_id, title, description, property_type, city, neighborhood,
        monthly_rent_etb, bedrooms, bathrooms, listing_status
      ) values (
        '${advertiserId}', '${title}', 'Bright apartment with parking and water.',
        'apartment', 'Addis Ababa', 'Bole', ${rent}, 2, 1, 'active'
      ) returning id
    `);
    return rows[0].id;
  };
  const subjectId = await insertActiveProperty(ALICE, "Verified advertiser property", 25000);
  await insertActiveProperty(BOB, "Unverified comparison one", 20000);
  await insertActiveProperty(BOB, "Unverified comparison two", 22000);
  await insertActiveProperty(BOB, "Unverified comparison three", 24000);
  await db.exec(`update public.advertiser_profiles set verification_status = 'verified' where user_id = '${ALICE}'`);

  const hiddenComparisons = await asUser(db, null, `
    select * from public.price_insight('${subjectId}')
  `, "anon");
  assert.equal(hiddenComparisons.rows.length, 0);

  await db.exec(`update public.advertiser_profiles set verification_status = 'verified' where user_id = '${BOB}'`);
  const verifiedComparisons = await asUser(db, null, `
    select scope, similar_count from public.price_insight('${subjectId}')
  `, "anon");
  assert.deepEqual(verifiedComparisons.rows, [{ scope: "neighborhood", similar_count: 3 }]);
});
