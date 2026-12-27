import test from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, asUser, readMigration, ALICE, BOB, CAROL } from "./testDatabase.js";
import { AMENITIES, amenityLabel, propertySortOrder } from "../src/lib/propertyOptions.js";
import { REPORT_REASONS } from "../src/lib/reportReasons.js";

test("property sorting supports newest and price in both directions", () => {
  assert.deepEqual(propertySortOrder("newest"), { column: "created_at", ascending: false });
  assert.deepEqual(propertySortOrder("price_low"), { column: "monthly_rent_etb", ascending: true });
  assert.deepEqual(propertySortOrder("price_high"), { column: "monthly_rent_etb", ascending: false });
  assert.deepEqual(propertySortOrder("nonsense"), { column: "created_at", ascending: false });
});

test("amenities have readable labels", () => {
  assert.ok(AMENITIES.length >= 10);
  assert.equal(amenityLabel("security_guard"), "Security guard");
  assert.equal(amenityLabel("unknown_thing"), "unknown_thing");
});

test("report reasons cover every tenant report type", () => {
  const values = REPORT_REASONS.map((reason) => reason.value);
  for (const expected of [
    "fake_photos",
    "nonexistent_property",
    "duplicate_listing",
    "impersonation",
    "incorrect_price_or_details",
    "suspicious_phone_or_scam",
  ]) {
    assert.ok(values.includes(expected), `missing report reason ${expected}`);
  }
});

async function databaseWithTenantFeatures() {
  const db = await freshDatabase();
  await db.exec(readMigration("008_tenant_reports_and_admin_investigation.sql"));
  // 013 must be safe to run twice (dashboard SQL editor + CLI push).
  await db.exec(readMigration("013_tenant_saved_properties_amenities_and_account.sql"));
  await db.exec(readMigration("013_tenant_saved_properties_amenities_and_account.sql"));

  await asUser(db, ALICE, "select public.complete_onboarding('Alem Tadesse', false, true, 'owner', 'Addis Homes')");
  await asUser(db, BOB, "select public.complete_onboarding('Bekele Alemu', true, false, null, null)");
  await asUser(db, CAROL, "select public.complete_onboarding('Chaltu Bekele', true, false, null, null)");

  const { rows } = await asUser(db, ALICE, `
    insert into public.properties (
      advertiser_id, title, description, property_type, city, neighborhood,
      monthly_rent_etb, bedrooms, bathrooms, amenities
    ) values (
      '${ALICE}', 'Apartment near Bole', 'Bright apartment with parking and water.',
      'apartment', 'Addis Ababa', 'Bole', 25000, 2, 1,
      array['parking', 'security_guard']
    ) returning id
  `);
  const propertyId = rows[0].id;
  await db.exec(`
    update public.advertiser_profiles set verification_status = 'verified' where user_id = '${ALICE}';
    update public.properties set listing_status = 'active' where id = '${propertyId}';
  `);
  return { db, propertyId };
}

test("tenants can save, view, and remove saved properties; others cannot see them", async () => {
  const { db, propertyId } = await databaseWithTenantFeatures();

  await asUser(db, CAROL, `
    insert into public.saved_properties (tenant_id, property_id)
    values ('${CAROL}', '${propertyId}')
  `);
  const mine = await asUser(db, CAROL, "select property_id from public.saved_properties");
  assert.equal(mine.rows.length, 1);
  assert.equal(mine.rows[0].property_id, propertyId);

  const otherTenant = await asUser(db, BOB, "select property_id from public.saved_properties");
  assert.equal(otherTenant.rows.length, 0);

  // A tenant cannot save into somebody else's list.
  await assert.rejects(asUser(db, BOB, `
    insert into public.saved_properties (tenant_id, property_id)
    values ('${CAROL}', '${propertyId}')
  `), /row-level security/);

  // The saved property stays readable after it is rented out.
  await db.exec(`update public.properties set availability_status = 'rented' where id = '${propertyId}'`);
  const stillVisible = await asUser(db, CAROL, `select id from public.properties where id = '${propertyId}'`);
  assert.equal(stillVisible.rows.length, 1);

  await asUser(db, CAROL, `delete from public.saved_properties where property_id = '${propertyId}'`);
  const afterRemove = await asUser(db, CAROL, "select property_id from public.saved_properties");
  assert.equal(afterRemove.rows.length, 0);
});

test("tenants can report with the new reasons and see advertiser info without a phone number", async () => {
  const { db, propertyId } = await databaseWithTenantFeatures();

  const report = await asUser(db, CAROL, `
    select public.submit_property_report(
      '${propertyId}', 'fake_photos',
      'The photos in this listing belong to a hotel and not this apartment.'
    ) as id
  `);
  assert.ok(report.rows[0].id);

  const info = await asUser(db, CAROL, `select * from public.public_advertiser_info('${propertyId}')`);
  assert.equal(info.rows.length, 1);
  assert.equal(info.rows[0].display_name, "Addis Homes");
  assert.equal(info.rows[0].advertiser_type, "owner");
  assert.equal(info.rows[0].identity_verified, true);
  assert.equal(info.rows[0].phone, undefined);
});

test("amenities are restricted to the known list", async () => {
  const { db } = await databaseWithTenantFeatures();
  await assert.rejects(asUser(db, ALICE, `
    insert into public.properties (
      advertiser_id, title, description, property_type, city, neighborhood,
      monthly_rent_etb, bedrooms, bathrooms, amenities
    ) values (
      '${ALICE}', 'House in CMC', 'A house with a made up amenity value here.',
      'house', 'Addis Ababa', 'CMC', 40000, 3, 2, array['private_airport']
    )
  `), /properties_amenities_check/);
});
