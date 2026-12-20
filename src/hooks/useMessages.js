import { useState, useEffect } from 'react';
import { collection, query, onSnapshot, orderBy, limit } from 'firebase/firestore';
import { db } from '../services/firebase';

/**
 * Hook to listen to messages in a specific chat
 * @param {string} chatId - The ID of the chat document
 */
export function useMessages(chatId, userId) {
  const [messageState, setMessageState] = useState({
    key: null,
    messages: [],
    loading: true,
    error: null
  });
  const subscriptionKey = chatId && userId ? `${userId}:${chatId}` : null;

  useEffect(() => {
    if (!subscriptionKey) return undefined;

    let active = true;
    const messagesRef = collection(db, 'chats', chatId, 'messages');
    const q = query(messagesRef, orderBy('createdAt', 'desc'), limit(100));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      if (!active) return;
      const msgs = snapshot.docs.map((messageDoc) => ({
        id: messageDoc.id,
        ...messageDoc.data({ serverTimestamps: 'estimate' })
      })).reverse();
      setMessageState({
        key: subscriptionKey,
        messages: msgs,
        loading: false,
        error: null
      });
    }, (err) => {
      if (!active) return;
      console.error("useMessages listener error:", err);
      setMessageState({
        key: subscriptionKey,
        messages: [],
        loading: false,
        error: "Failed to sync messages."
      });
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [chatId, subscriptionKey]);

  if (!subscriptionKey) {
    return { messages: [], loading: false, error: null };
  }

  if (messageState.key !== subscriptionKey) {
    return { messages: [], loading: true, error: null };
  }

  return messageState;
}
