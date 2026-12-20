import assert from 'node:assert/strict';
import test from 'node:test';
import { filterMessagesAfterClear, isConversationVisible } from '../src/utils/chatVisibility.js';
import { createChatSettingsSubscriptionManager } from '../src/utils/chatSettingsSubscriptions.js';

const timestamp = (seconds, nanoseconds = 0) => ({ seconds, nanoseconds });

test('missing settings keep a conversation visible', () => {
  assert.equal(isConversationVisible({ updatedAt: timestamp(10) }), true);
  assert.equal(isConversationVisible({
    updatedAt: timestamp(10),
    settings: { hiddenAt: null },
  }), true);
});

test('a hidden conversation stays hidden until newer chat activity', () => {
  const hiddenAt = timestamp(20, 500_000_000);
  assert.equal(isConversationVisible({ updatedAt: timestamp(20, 499_999_999), settings: { hiddenAt } }), false);
  assert.equal(isConversationVisible({ updatedAt: hiddenAt, settings: { hiddenAt } }), false);
  assert.equal(isConversationVisible({ updatedAt: timestamp(20, 500_000_001), settings: { hiddenAt } }), true);
  assert.equal(isConversationVisible({ settings: { hiddenAt } }), false);
});

test('clearing history excludes messages at or before the exact clear timestamp', () => {
  const clearedAt = timestamp(30, 500_000_000);
  const messages = [
    { id: 'old', createdAt: timestamp(30, 499_999_999) },
    { id: 'same', createdAt: clearedAt },
    { id: 'new', createdAt: timestamp(30, 500_000_001) },
  ];

  assert.deepEqual(filterMessagesAfterClear(messages, clearedAt).map(({ id }) => id), ['new']);
});

test('missing clear timestamp leaves the message list unchanged', () => {
  const messages = [{ id: 'old', createdAt: timestamp(1) }, { id: 'new', createdAt: timestamp(2) }];
  assert.deepEqual(filterMessagesAfterClear(messages, null), messages);
});

test('settings subscriptions keep values independent for multiple chats', () => {
  const listeners = new Map();
  const settings = new Map();
  const manager = createChatSettingsSubscriptionManager(
    (chatId, onSettings) => {
      listeners.set(chatId, onSettings);
      return () => listeners.delete(chatId);
    },
    (chatId, chatSettings) => settings.set(chatId, chatSettings),
    () => {},
  );

  manager.reconcile(['chat-a', 'chat-b']);
  listeners.get('chat-a')({ hiddenAt: 'a' });
  listeners.get('chat-b')({ clearedAt: 'b' });

  assert.deepEqual(settings.get('chat-a'), { hiddenAt: 'a' });
  assert.deepEqual(settings.get('chat-b'), { clearedAt: 'b' });
  manager.cleanup();
});

test('settings listeners reconcile when chats disappear and clean up on user changes', () => {
  const starts = [];
  const stops = [];
  const createManager = (userId) => createChatSettingsSubscriptionManager(
    (chatId) => {
      starts.push(`${userId}:${chatId}`);
      return () => stops.push(`${userId}:${chatId}`);
    },
    () => {},
    () => {},
  );

  const firstUser = createManager('user-a');
  firstUser.reconcile(['chat-a', 'chat-b']);
  firstUser.reconcile(['chat-b', 'chat-c']);
  assert.deepEqual(stops, ['user-a:chat-a']);
  assert.deepEqual(starts, ['user-a:chat-a', 'user-a:chat-b', 'user-a:chat-c']);

  firstUser.cleanup();
  const secondUser = createManager('user-b');
  secondUser.reconcile(['chat-b']);
  secondUser.cleanup();

  assert.deepEqual(stops, ['user-a:chat-a', 'user-a:chat-b', 'user-a:chat-c', 'user-b:chat-b']);
  assert.deepEqual(starts.slice(3), ['user-b:chat-b']);
});
