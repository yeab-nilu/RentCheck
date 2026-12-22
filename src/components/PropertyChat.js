"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import {
  fetchPropertyChatInbox,
  fetchPropertyChatMessages,
  markPropertyConversationRead,
  sendPropertyChatMessage,
  subscribeToPropertyChat,
  unsubscribeFromPropertyChat,
} from "@/lib/propertyChatService";
import styles from "./PropertyChat.module.css";

export default function PropertyChat() {
  const params = useParams();
  const conversationId = typeof params?.conversationId === "string" ? params.conversationId : null;
  const [inbox, setInbox] = useState([]);
  const [messages, setMessages] = useState([]);
  const [userId, setUserId] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const messagesEndRef = useRef(null);
  const conversation = inbox.find((item) => item.conversation_id === conversationId);
  const hasConversation = Boolean(conversation);

  useEffect(() => {
    let active = true;
    async function loadInbox(showLoading = false) {
      if (showLoading) setLoading(true);
      setError("");
      try {
        const [items, { data, error: authError }] = await Promise.all([
          fetchPropertyChatInbox(),
          supabase.auth.getUser(),
        ]);
        if (authError) throw authError;
        if (!active) return;
        setInbox(items);
        setUserId(data.user?.id || "");
      } catch (loadError) {
        if (active) setError(loadError.message || "Could not load your messages.");
      } finally {
        if (active && showLoading) setLoading(false);
      }
    }
    loadInbox(true);
    const intervalId = window.setInterval(() => loadInbox(), 15000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [attempt]);

  const refreshMessages = useCallback(async () => {
    if (!conversationId) return;
    const updatedMessages = await fetchPropertyChatMessages(conversationId);
    setMessages(updatedMessages);
    await markPropertyConversationRead(conversationId);
    setError("");
    setInbox((items) => items.map((item) => (
      item.conversation_id === conversationId ? { ...item, unread_count: 0 } : item
    )));
  }, [conversationId]);

  useEffect(() => {
    if (!conversationId || !hasConversation) return undefined;
    let active = true;
    setLoadingMessages(true);
    setError("");
    const channel = subscribeToPropertyChat(conversationId, () => {
      refreshMessages().catch((loadError) => {
        if (active) setError(loadError.message || "Could not refresh this conversation.");
      });
    }, (status) => {
      if (active && (status === "CHANNEL_ERROR" || status === "TIMED_OUT")) {
        setError("Live updates are unavailable. Reload the page to check for new messages.");
      }
    });

    refreshMessages()
      .catch((loadError) => {
        if (active) setError(loadError.message || "Could not load this conversation.");
      })
      .finally(() => {
        if (active) setLoadingMessages(false);
      });

    return () => {
      active = false;
      unsubscribeFromPropertyChat(channel).catch((channelError) => {
        console.error("Could not close the chat realtime subscription.", channelError);
      });
    };
  }, [conversationId, hasConversation, refreshMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handleSend(event) {
    event.preventDefault();
    const body = draft.trim();
    if (!body || sending || !conversationId) return;
    setSending(true);
    setError("");
    try {
      await sendPropertyChatMessage(conversationId, body);
      setDraft("");
      await refreshMessages();
      const updatedInbox = await fetchPropertyChatInbox();
      setInbox(updatedInbox);
    } catch (sendError) {
      setError(sendError.message || "Could not send your message.");
    } finally {
      setSending(false);
    }
  }

  if (loading) return <section className={styles.state}>Loading messages...</section>;
  if (error && !inbox.length) {
    return (
      <section className={styles.state}>
        <p role="alert">{error}</p>
        <button type="button" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
      </section>
    );
  }

  if (conversationId && !conversation) {
    return (
      <section className={styles.state}>
        <p>This conversation is unavailable or you do not have access to it.</p>
        <Link href="/messages">Back to messages</Link>
      </section>
    );
  }

  return (
    <section className={styles.workspace}>
      <div className={styles.inbox}>
        <div className={styles.inboxHeader}>
          <div><p className={styles.eyebrow}>YOUR CONVERSATIONS</p><h2>Messages</h2></div>
          <span>{inbox.length}</span>
        </div>
        <p className={styles.inboxDisclosure}>
          RentCheck administrators may review conversations for safety and support. Do not send payment details or personal documents.
        </p>
        {inbox.length ? inbox.map((item) => (
          <Link
            className={`${styles.conversationLink} ${item.conversation_id === conversationId ? styles.selected : ""}`}
            href={`/messages/${item.conversation_id}`}
            key={item.conversation_id}
          >
            <span className={styles.conversationTop}>
              <strong>{item.other_party_name}</strong>
              {!!item.unread_count && <small>{item.unread_count}</small>}
            </span>
            <span className={styles.property}>{item.property_title}</span>
            <span className={styles.preview}>{item.last_message || "Start the conversation"}</span>
          </Link>
        )) : (
          <p className={styles.emptyInbox}>No conversations yet. Start one from a verified property listing.</p>
        )}
      </div>

      <div className={styles.thread}>
        {conversation ? (
          <>
            <header className={styles.threadHeader}>
              <div>
                <p className={styles.eyebrow}>{conversation.participant_role === "renter" ? "ADVERTISER" : "RENTER"}</p>
                <h2>{conversation.other_party_name}</h2>
                <p>{conversation.property_title} · {conversation.neighborhood}, {conversation.city}</p>
              </div>
              <Link href="/properties">Browse listings</Link>
            </header>
            <p className={styles.disclosure}>
              Privacy notice: RentCheck administrators may review this conversation for safety and support.
              Keep payments and personal documents off chat.
            </p>
            <div className={styles.messages} aria-live="polite">
              {loadingMessages && !messages.length ? <p className={styles.emptyThread}>Loading conversation...</p> : null}
              {!loadingMessages && !messages.length ? <p className={styles.emptyThread}>Send a message to begin.</p> : null}
              {messages.map((message) => {
                const ownMessage = message.sender_id === userId;
                return (
                  <article className={`${styles.message} ${ownMessage ? styles.ownMessage : ""}`} key={message.id}>
                    <p>{message.body}</p>
                    <time dateTime={message.created_at}>
                      {ownMessage ? "You · " : `${conversation.participant_role === "renter" ? "Advertiser" : "Renter"} · `}
                      {new Date(message.created_at).toLocaleString()}
                    </time>
                  </article>
                );
              })}
              <div ref={messagesEndRef} />
            </div>
            <form className={styles.composer} onSubmit={handleSend}>
              <label className={styles.visuallyHidden} htmlFor="chat-message">Message</label>
              <textarea
                id="chat-message"
                maxLength={2000}
                rows={3}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Write a message..."
                required
              />
              <div><small>{draft.length}/2000 characters</small><button type="submit" disabled={sending || !draft.trim()}>{sending ? "Sending..." : "Send message"}</button></div>
            </form>
          </>
        ) : (
          <div className={styles.threadEmpty}>
            <span aria-hidden="true">✉</span>
            <h2>Select a conversation</h2>
            <p>Messages with verified listing advertisers appear here.</p>
          </div>
        )}
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </section>
  );
}
