function timestampParts(value) {
  if (Number.isInteger(value?.seconds)) {
    return { seconds: value.seconds, nanoseconds: value.nanoseconds || 0 };
  }

  const millis = value instanceof Date ? value.getTime() : value?.toMillis?.();
  if (!Number.isFinite(millis)) return null;
  const seconds = Math.floor(millis / 1000);
  return { seconds, nanoseconds: Math.floor((millis - seconds * 1000) * 1_000_000) };
}

export function compareTimestamps(left, right) {
  const leftParts = timestampParts(left);
  const rightParts = timestampParts(right);
  if (!leftParts || !rightParts) return null;

  if (leftParts.seconds !== rightParts.seconds) {
    return Math.sign(leftParts.seconds - rightParts.seconds);
  }
  return Math.sign(leftParts.nanoseconds - rightParts.nanoseconds);
}

export function isConversationVisible(chat) {
  if (chat.settingsStatus === 'loading') return false;
  if (chat.settingsStatus === 'error') return true;

  const hiddenAt = chat.settings?.hiddenAt;
  if (!hiddenAt) return true;

  const comparison = compareTimestamps(chat.updatedAt, hiddenAt);
  return comparison === 1;
}

export function isMessageAfterClear(message, clearedAt) {
  if (!clearedAt) return true;
  return compareTimestamps(message.createdAt, clearedAt) === 1;
}

export function filterMessagesAfterClear(messages, clearedAt) {
  return messages.filter((message) => isMessageAfterClear(message, clearedAt));
}

export function clearTimestampKey(value) {
  const parts = timestampParts(value);
  return parts ? `${parts.seconds}:${parts.nanoseconds}` : 'uncleared';
}
