import test from "node:test";
import assert from "node:assert/strict";
import { freshDatabase, asUser, ALICE, BOB, CAROL } from "./testDatabase.js";

async function databaseWithChat() {
  const db = await freshDatabase();
  await asUser(db, ALICE, "select public.complete_onboarding('Alem Tadesse', false, true, 'owner', 'Addis Homes')");
  await asUser(db, BOB, "select public.complete_onboarding('Bekele Alemu', false, true, 'agent', null)");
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

test("renters can start one conversation per public listing and exchange messages", async () => {
  const { db, propertyId } = await databaseWithChat();
  const start = `select public.start_property_conversation('${propertyId}') as id`;
  const { rows: first } = await asUser(db, CAROL, start);
  const { rows: duplicate } = await asUser(db, CAROL, start);
  assert.equal(duplicate[0].id, first[0].id);

  await asUser(db, CAROL, `
    insert into public.property_chat_messages (conversation_id, sender_id, body)
    values ('${first[0].id}', '${CAROL}', 'Is the apartment still available?')
  `);
  const renterInbox = await asUser(db, CAROL, "select * from public.get_property_chat_inbox()");
  assert.equal(renterInbox.rows[0].unread_count, 0);
  assert.equal(renterInbox.rows[0].other_party_name, "Addis Homes");

  const advertiserInbox = await asUser(db, ALICE, "select * from public.get_property_chat_inbox()");
  assert.equal(advertiserInbox.rows[0].unread_count, 1);
  await asUser(db, ALICE, `select public.mark_property_conversation_read('${first[0].id}')`);
  const readInbox = await asUser(db, ALICE, "select * from public.get_property_chat_inbox()");
  assert.equal(readInbox.rows[0].unread_count, 0);

  const response = await asUser(db, ALICE, `
    insert into public.property_chat_messages (conversation_id, sender_id, body)
    values ('${first[0].id}', '${ALICE}', 'Yes, it is available.')
    returning body
  `);
  assert.equal(response.rows[0].body, "Yes, it is available.");
});

test("nonparticipants cannot read conversations or send messages; admins are read-only and audited", async () => {
  const { db, propertyId } = await databaseWithChat();
  const { rows } = await asUser(db, CAROL, `select public.start_property_conversation('${propertyId}') as id`);
  const conversationId = rows[0].id;
  await asUser(db, CAROL, `
    insert into public.property_chat_messages (conversation_id, sender_id, body)
    values ('${conversationId}', '${CAROL}', 'Can I schedule a visit?')
  `);

  const unrelatedInbox = await asUser(db, BOB, "select * from public.get_property_chat_inbox()");
  assert.equal(unrelatedInbox.rows.length, 0);
  const unrelatedMessages = await asUser(db, BOB, "select * from public.property_chat_messages");
  assert.equal(unrelatedMessages.rows.length, 0);
  await assert.rejects(asUser(db, BOB, `
    insert into public.property_chat_messages (conversation_id, sender_id, body)
    values ('${conversationId}', '${BOB}', 'I should not be able to send this.')
  `), /row-level security/);

  await db.exec(`insert into public.user_roles (user_id, role) values ('${BOB}', 'admin')`);
  const directAdminRead = await asUser(db, BOB, "select * from public.property_chat_messages");
  assert.equal(directAdminRead.rows.length, 0);
  const adminInbox = await asUser(db, BOB, "select * from public.get_admin_property_chat_inbox()");
  assert.equal(adminInbox.rows.length, 1);
  const monitored = await asUser(db, BOB, `select * from public.get_admin_property_chat_messages('${conversationId}')`);
  assert.equal(monitored.rows[0].body, "Can I schedule a visit?");
  await assert.rejects(asUser(db, BOB, `
    insert into public.property_chat_messages (conversation_id, sender_id, body)
    values ('${conversationId}', '${BOB}', 'Admins cannot participate.')
  `), /row-level security/);
  await assert.rejects(asUser(db, BOB, `
    select public.mark_property_conversation_read('${conversationId}')
  `), /Administrator access is read-only/);
  await db.exec(`insert into public.user_roles (user_id, role) values ('${ALICE}', 'admin')`);
  await assert.rejects(asUser(db, ALICE, `
    insert into public.property_chat_messages (conversation_id, sender_id, body)
    values ('${conversationId}', '${ALICE}', 'Admin role is read-only even for participants.')
  `), /row-level security/);

  const audit = await asUser(db, BOB, `
    select action, conversation_id from public.chat_admin_access_log order by id
  `);
  assert.deepEqual(audit.rows, [
    { action: "list", conversation_id: null },
    { action: "view_messages", conversation_id: conversationId },
  ]);
});

test("only renters can start a conversation, and unverified listings cannot be messaged", async () => {
  const { db, propertyId } = await databaseWithChat();
  await assert.rejects(
    asUser(db, ALICE, `select public.start_property_conversation('${propertyId}')`),
    /Only signed-in renters/
  );
  await db.exec(`update public.advertiser_profiles set verification_status = 'rejected' where user_id = '${ALICE}'`);
  await assert.rejects(
    asUser(db, CAROL, `select public.start_property_conversation('${propertyId}')`),
    /not available for messaging/
  );
  await assert.rejects(
    asUser(db, null, `select public.start_property_conversation('${propertyId}')`, "anon"),
    /permission denied/
  );
});
