"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  fetchAdminPropertyChatInbox,
  fetchAdminPropertyChatMessages,
} from "@/lib/propertyChatService";
import styles from "./PropertyChat.module.css";

export default function AdminChatMonitor() {
  const params = useParams();
  const conversationId = typeof params?.conversationId === "string" ? params.conversationId : null;
  const [inbox, setInbox] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const messagesEndRef = useRef(null);
  const conversation = inbox.find((item) => item.conversation_id === conversationId);
  const hasConversation = Boolean(conversation);

  useEffect(() => {
    let active = true;
    async function loadInbox() {
      setLoading(true);
      setError("");
      try {
        const items = await fetchAdminPropertyChatInbox();
        if (active) setInbox(items);
      } catch (loadError) {
        if (active) setError(loadError.message || "Could not load monitored conversations.");
      } finally {
        if (active) setLoading(false);
      }
    }
    loadInbox();
    return () => { active = false; };
  }, [attempt]);

  const refreshMessages = useCallback(async () => {
    if (!conversationId) return;
    const updatedMessages = await fetchAdminPropertyChatMessages(conversationId);
    setMessages(updatedMessages);
    setError("");
    const latest = updatedMessages.at(-1);
    setInbox((items) => items.map((item) => (
      item.conversation_id === conversationId
        ? {
            ...item,
            message_count: updatedMessages.length,
            last_message: latest?.body || null,
            last_message_at: latest?.created_at || item.last_message_at,
          }
        : item
    )));
  }, [conversationId]);

  useEffect(() => {
    if (!conversationId || !hasConversation) return undefined;
    let active = true;
    setLoadingMessages(true);
    setError("");
    const loadMessages = () => {
      refreshMessages().catch((loadError) => {
        if (active) setError(loadError.message || "Could not load monitored messages.");
      }).finally(() => {
        if (active) setLoadingMessages(false);
      });
    };
    loadMessages();
    const intervalId = window.setInterval(loadMessages, 15000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [conversationId, hasConversation, refreshMessages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  if (loading) return <section className={styles.state}>Loading monitored conversations...</section>;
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
        <p>This conversation is unavailable.</p>
        <Link href="/admin/chats">Back to monitored chats</Link>
      </section>
    );
  }

  return (
    <section className={styles.workspace}>
      <div className={styles.inbox}>
        <div className={styles.inboxHeader}>
          <div><p className={styles.eyebrow}>SAFETY OVERSIGHT</p><h2>Monitored chats</h2></div>
          <div className={styles.inboxActions}>
            <span>{inbox.length}</span>
            <button type="button" onClick={() => setAttempt((value) => value + 1)}>Refresh</button>
          </div>
        </div>
        {inbox.length ? inbox.map((item) => (
          <Link
            className={`${styles.conversationLink} ${item.conversation_id === conversationId ? styles.selected : ""}`}
            href={`/admin/chats/${item.conversation_id}`}
            key={item.conversation_id}
          >
            <span className={styles.conversationTop}><strong>{item.property_title}</strong></span>
            <span className={styles.property}>{item.renter_name} ↔ {item.advertiser_name}</span>
            <span className={styles.preview}>{item.last_message || "No messages yet"}</span>
          </Link>
        )) : (
          <p className={styles.emptyInbox}>No listing conversations have started.</p>
        )}
      </div>

      <div className={styles.thread}>
        {conversation ? (
          <>
            <header className={styles.threadHeader}>
              <div>
                <p className={styles.eyebrow}>READ-ONLY ADMIN VIEW</p>
                <h2>{conversation.property_title}</h2>
                <p>{conversation.renter_name} ↔ {conversation.advertiser_name} · {conversation.neighborhood}, {conversation.city}</p>
              </div>
              <Link href="/admin/reports">Review reports</Link>
            </header>
            <p className={styles.disclosure}>
              This view is read-only. Opening conversations is recorded in the chat access audit log.
              Admins cannot send messages as either participant.
            </p>
            <p className={styles.messageCount}>{conversation.message_count} messages · updates every 15 seconds</p>
            <div className={styles.messages} aria-live="polite">
              {loadingMessages && !messages.length ? <p className={styles.emptyThread}>Loading conversation...</p> : null}
              {!loadingMessages && !messages.length ? <p className={styles.emptyThread}>No messages in this conversation yet.</p> : null}
              {messages.map((message) => (
                <article className={styles.message} key={message.id}>
                  <p>{message.body}</p>
                  <time dateTime={message.created_at}>
                    {message.sender_name} · {new Date(message.created_at).toLocaleString()}
                  </time>
                </article>
              ))}
              <div ref={messagesEndRef} />
            </div>
          </>
        ) : (
          <div className={styles.threadEmpty}>
            <span aria-hidden="true">⌕</span>
            <h2>Select a conversation</h2>
            <p>Access is logged when you open the monitored conversation list and message history.</p>
          </div>
        )}
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </section>
  );
}
