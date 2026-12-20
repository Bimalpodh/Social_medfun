import { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from '../services/firebase';
import { getUsersByIds } from '../services/userService';
import { DEFAULT_CHAT_SETTINGS, subscribeToChatSettingsDocument } from '../services/chatSettingsService';
import { createChatSettingsSubscriptionManager } from '../utils/chatSettingsSubscriptions';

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
    let settingsByChatId = new Map();
    const settingsStatusByChatId = new Map();
    const profileCache = new Map();
    const profileRequests = new Map();
    const chatsRef = collection(db, 'chats');
    const q = query(
      chatsRef, 
      where('participants', 'array-contains', userId),
      orderBy('updatedAt', 'desc')
    );

    const settingsSubscriptions = createChatSettingsSubscriptionManager(
      (chatId, onSettings, onError) => subscribeToChatSettingsDocument(chatId, onSettings, onError),
      (chatId, settings) => {
        if (!active) return;
        settingsByChatId.set(chatId, settings);
        settingsStatusByChatId.set(chatId, 'ready');
        setChatState((current) => current.userId === userId
          ? {
            ...current,
            chats: current.chats.map((chat) => chat.id === chatId
              ? { ...chat, settings, settingsStatus: 'ready' }
              : chat),
          }
          : current);
      },
      (chatId, error) => {
        if (!active) return;
        console.error(`Chat settings listener error for chat ${chatId}:`, error);
        settingsByChatId.set(chatId, { ...DEFAULT_CHAT_SETTINGS });
        settingsStatusByChatId.set(chatId, 'error');
        setChatState((current) => current.userId === userId
          ? {
            ...current,
            chats: current.chats.map((chat) => chat.id === chatId
              ? {
                ...chat,
                settings: settingsByChatId.get(chatId),
                settingsStatus: 'error',
              }
              : chat),
          }
          : current);
      },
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
          chatData.push({
            id: doc.id,
            ...data,
            otherId,
            settings: { ...DEFAULT_CHAT_SETTINGS, ...settingsByChatId.get(doc.id) },
          });
        });

        chatData.forEach(({ id }) => {
          if (settingsStatusByChatId.has(id)) return;
          settingsByChatId.set(id, { ...DEFAULT_CHAT_SETTINGS });
          settingsStatusByChatId.set(id, 'loading');
        });
        const currentChatIds = new Set(chatData.map(({ id }) => id));
        for (const chatId of settingsByChatId.keys()) {
          if (currentChatIds.has(chatId)) continue;
          settingsByChatId.delete(chatId);
          settingsStatusByChatId.delete(chatId);
        }
        settingsSubscriptions.reconcile(currentChatIds);

        chatData.forEach((chat) => {
          chat.settings = { ...DEFAULT_CHAT_SETTINGS, ...settingsByChatId.get(chat.id) };
          chat.settingsStatus = settingsStatusByChatId.get(chat.id) || 'loading';
        });

        // Fetch each participant profile once for this subscription lifecycle.
        if (otherParticipantIds.size > 0) {
          const uncachedIds = Array.from(otherParticipantIds).filter(
            (id) => !profileCache.has(id) && !profileRequests.has(id)
          );

          if (uncachedIds.length > 0) {
            const request = getUsersByIds(uncachedIds)
              .then((profiles) => {
                const profilesById = new Map(profiles.map((profile) => [profile.uid, profile]));
                uncachedIds.forEach((id) => {
                  profileCache.set(id, profilesById.get(id) || null);
                });
              })
              .finally(() => {
                uncachedIds.forEach((id) => profileRequests.delete(id));
              });

            uncachedIds.forEach((id) => profileRequests.set(id, request));
          }

          await Promise.all(
            Array.from(otherParticipantIds, async (id) => {
              if (profileCache.has(id)) return;
              await profileRequests.get(id);
            })
          );

          const profileMap = new Map(
            Array.from(otherParticipantIds, (id) => [id, profileCache.get(id)])
          );
          
          const enrichedChats = chatData.map(chat => ({
            ...chat,
            user: profileMap.get(chat.otherId) || { name: 'Unknown User', avatar: '' },
            settings: { ...DEFAULT_CHAT_SETTINGS, ...settingsByChatId.get(chat.id) },
            settingsStatus: settingsStatusByChatId.get(chat.id) || 'loading',
          }));

          if (!active || currentVersion !== snapshotVersion) return;
          setChatState({
            userId,
            chats: enrichedChats,
            loading: false,
            error: null,
          });
        } else {
          if (!active || currentVersion !== snapshotVersion) return;
          setChatState({
            userId,
            chats: chatData,
            loading: false,
            error: null,
          });
        }
      } catch (err) {
        if (!active || currentVersion !== snapshotVersion) return;
        console.error("Error enrichment chats:", err);
        setChatState({
          userId,
          chats: [],
          loading: false,
          error: "Failed to load chat details.",
        });
      }
    }, (err) => {
      if (!active) return;
      console.error("useChats listener error:", err);
      setChatState({
        userId,
        chats: [],
        loading: false,
        error: "Failed to sync chats.",
      });
    });

    return () => {
      active = false;
      unsubscribe();
      settingsSubscriptions.cleanup();
    };
  }, [userId]);

  if (!userId) return { chats: [], loading: false, error: null };
  if (chatState.userId !== userId) {
    return { chats: [], loading: true, error: null };
  }

  return chatState;
}
