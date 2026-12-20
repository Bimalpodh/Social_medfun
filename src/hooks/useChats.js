import { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from '../services/firebase';
import { getUsersByIds } from '../services/userService';

/**
 * Hook to listen to a user's chats in real-time
 * @param {string} userId - The ID of the current user
 */
export function useChats(userId) {
  const [chatState, setChatState] = useState({
    userId: null,
    chats: [],
    loading: true,
    error: null
  });

  useEffect(() => {
    if (!userId) return undefined;

    let active = true;
    let snapshotVersion = 0;
    const chatsRef = collection(db, 'chats');
    const q = query(
      chatsRef, 
      where('participants', 'array-contains', userId),
      orderBy('updatedAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, async (snapshot) => {
      const currentVersion = ++snapshotVersion;

      try {
        const chatData = [];
        const otherParticipantIds = new Set();

        snapshot.forEach((doc) => {
          const data = doc.data();
          const otherId = data.participants.find(p => p !== userId);
          if (otherId) otherParticipantIds.add(otherId);
          chatData.push({ id: doc.id, ...data, otherId });
        });

        // Enrich with user profiles
        if (otherParticipantIds.size > 0) {
          const profiles = await getUsersByIds(Array.from(otherParticipantIds));
          const profileMap = profiles.reduce((acc, p) => ({ ...acc, [p.uid]: p }), {});
          
          const enrichedChats = chatData.map(chat => ({
            ...chat,
            user: profileMap[chat.otherId] || { name: 'Unknown User', avatar: '' }
          }));

          if (!active || currentVersion !== snapshotVersion) return;
          setChatState({ userId, chats: enrichedChats, loading: false, error: null });
        } else {
          if (!active || currentVersion !== snapshotVersion) return;
          setChatState({ userId, chats: chatData, loading: false, error: null });
        }
      } catch (err) {
        if (!active || currentVersion !== snapshotVersion) return;
        console.error("Error enrichment chats:", err);
        setChatState({
          userId,
          chats: [],
          loading: false,
          error: "Failed to load chat details."
        });
      }
    }, (err) => {
      if (!active) return;
      console.error("useChats listener error:", err);
      setChatState({
        userId,
        chats: [],
        loading: false,
        error: "Failed to sync chats."
      });
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [userId]);

  if (!userId) return { chats: [], loading: false, error: null };
  if (chatState.userId !== userId) {
    return { chats: [], loading: true, error: null };
  }

  return chatState;
}
