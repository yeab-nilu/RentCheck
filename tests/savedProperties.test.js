import test from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, asUser, readMigration, ALICE, BOB, CAROL } from "./testDatabase.js";

async function databaseWithSavedProperties() {
  const db = await freshDatabase();
  // 013 must be safe to run twice (dashboard SQL editor + CLI push).
  await db.exec(readMigration("013_saved_properties.sql"));
  await db.exec(readMigration("013_saved_properties.sql"));

  await asUser(db, ALICE, "select public.complete_onboarding('Alem Tadesse', false, true, 'owner', 'Addis Homes')");
  await asUser(db, BOB, "select public.complete_onboarding('Bekele Alemu', true, false, null, null)");
  await asUser(db, CAROL, "select public.complete_onboarding('Chaltu Bekele', true, false, null, null)");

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
  await db.exec(`
    update public.advertiser_profiles set verification_status = 'verified' where user_id = '${ALICE}';
    update public.properties set listing_status = 'active' where id = '${propertyId}';
  `);
  return { db, propertyId };
}

test("tenants can add, view, and remove saved properties; others cannot see them", async () => {
  const { db, propertyId } = await databaseWithSavedProperties();

  await asUser(db, CAROL, `
    insert into public.saved_properties (tenant_id, property_id)
    values ('${CAROL}', '${propertyId}')
  `);
  const mine = await asUser(db, CAROL, "select property_id from public.saved_properties");
  assert.equal(mine.rows.length, 1);
  assert.equal(mine.rows[0].property_id, propertyId);

  const otherTenant = await asUser(db, BOB, "select property_id from public.saved_properties");
  assert.equal(otherTenant.rows.length, 0);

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
