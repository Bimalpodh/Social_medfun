import { doc, getDoc, onSnapshot, runTransaction, serverTimestamp } from 'firebase/firestore';
import { auth, db } from './firebase';

const SETTINGS_COLLECTION = 'chatSettings';
const SETTING_FIELDS = ['hiddenAt', 'clearedAt', 'pinnedAt', 'mutedUntil'];

export const DEFAULT_CHAT_SETTINGS = Object.freeze({
  hiddenAt: null,
  clearedAt: null,
  pinnedAt: null,
  mutedUntil: null,
});

function getAuthenticatedUserId() {
  const userId = auth.currentUser?.uid;
  if (!userId) throw new Error('Sign in before accessing chat settings.');
  return userId;
}

function getSettingsRef(userId, chatId) {
  if (!chatId || typeof chatId !== 'string') {
    throw new Error('A valid chat ID is required.');
  }
  return doc(db, 'users', userId, SETTINGS_COLLECTION, chatId);
}

export async function getChatSettings(chatId) {
  const userId = getAuthenticatedUserId();
  const settingsSnapshot = await getDoc(getSettingsRef(userId, chatId));
  return settingsSnapshot.exists()
    ? { ...DEFAULT_CHAT_SETTINGS, ...settingsSnapshot.data() }
    : { ...DEFAULT_CHAT_SETTINGS };
}

export function subscribeToChatSettingsDocument(chatId, onSettings, onError) {
  if (typeof onSettings !== 'function' || typeof onError !== 'function') {
    throw new Error('Chat settings listeners require success and error callbacks.');
  }

  const userId = getAuthenticatedUserId();
  const settingsRef = getSettingsRef(userId, chatId);
  return onSnapshot(settingsRef, (snapshot) => {
    const settings = snapshot.exists()
      ? { ...DEFAULT_CHAT_SETTINGS, ...snapshot.data({ serverTimestamps: 'estimate' }) }
      : { ...DEFAULT_CHAT_SETTINGS };
    onSettings(settings);
  }, onError);
}

export async function updateChatSettings(chatId, updates) {
  const userId = getAuthenticatedUserId();
  if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
    throw new Error('Chat settings updates must be an object.');
  }

  const updateFields = Object.keys(updates);
  if (updateFields.length === 0 || updateFields.some((field) => !SETTING_FIELDS.includes(field))) {
    throw new Error(`Chat settings updates may only contain: ${SETTING_FIELDS.join(', ')}.`);
  }

  const settingsRef = getSettingsRef(userId, chatId);
  await runTransaction(db, async (transaction) => {
    const settingsSnapshot = await transaction.get(settingsRef);
    const settings = {
      ...(settingsSnapshot.exists() ? settingsSnapshot.data() : DEFAULT_CHAT_SETTINGS),
      ...updates,
      updatedAt: serverTimestamp(),
    };

    transaction.set(settingsRef, settings);
  });
}

export function hideChatForMe(chatId) {
  return updateChatSettings(chatId, { hiddenAt: serverTimestamp() });
}

export function clearChatHistoryForMe(chatId) {
  return updateChatSettings(chatId, { clearedAt: serverTimestamp() });
}
