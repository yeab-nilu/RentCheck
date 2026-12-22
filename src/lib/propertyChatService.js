import { supabase } from "@/lib/supabaseClient";

export async function startPropertyConversation(propertyId) {
  const { data, error } = await supabase.rpc("start_property_conversation", {
    p_property_id: propertyId,
  });
  if (error) throw error;
  return data;
}

export async function fetchPropertyChatInbox() {
  const { data, error } = await supabase.rpc("get_property_chat_inbox");
  if (error) throw error;
  return data || [];
}

export async function fetchPropertyChatMessages(conversationId) {
  const { data, error } = await supabase
    .from("property_chat_messages")
    .select("id, conversation_id, sender_id, body, created_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true });
  if (error) throw error;
  return data || [];
}

export async function sendPropertyChatMessage(conversationId, body) {
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!userData.user) throw new Error("Sign in again to send a message.");

  const { error } = await supabase.from("property_chat_messages").insert({
    conversation_id: conversationId,
    sender_id: userData.user.id,
    body: body.trim(),
  });
  if (error) throw error;
}

export async function markPropertyConversationRead(conversationId) {
  const { error } = await supabase.rpc("mark_property_conversation_read", {
    p_conversation_id: conversationId,
  });
  if (error) throw error;
}

export async function fetchAdminPropertyChatInbox() {
  const { data, error } = await supabase.rpc("get_admin_property_chat_inbox");
  if (error) throw error;
  return data || [];
}

export async function fetchAdminPropertyChatMessages(conversationId) {
  const { data, error } = await supabase.rpc("get_admin_property_chat_messages", {
    p_conversation_id: conversationId,
  });
  if (error) throw error;
  return data || [];
}

export function subscribeToPropertyChat(conversationId, onMessage, onStatus) {
  return supabase
    .channel(`property-chat-${conversationId}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "property_chat_messages",
        filter: `conversation_id=eq.${conversationId}`,
      },
      onMessage
    )
    .subscribe(onStatus);
}

export async function unsubscribeFromPropertyChat(channel) {
  if (!channel) return;
  const status = await supabase.removeChannel(channel);
  if (status !== "ok") throw new Error(`Realtime subscription cleanup failed: ${status}`);
}
