export function createChatSettingsSubscriptionManager(subscribe, onSettings, onError) {
  const subscriptions = new Map();
  let disposed = false;

  function reconcile(chatIds) {
    if (disposed) return;

    const chatIdSet = new Set(chatIds);
    for (const [chatId, subscription] of subscriptions) {
      if (chatIdSet.has(chatId)) continue;
      subscription.active = false;
      subscription.unsubscribe();
      subscriptions.delete(chatId);
    }

    chatIdSet.forEach((chatId) => {
      if (subscriptions.has(chatId)) return;

      const subscription = { active: true, unsubscribe: () => {} };
      subscriptions.set(chatId, subscription);
      try {
        subscription.unsubscribe = subscribe(
          chatId,
          (settings) => {
            if (subscription.active) onSettings(chatId, settings);
          },
          (error) => {
            if (subscription.active) onError(chatId, error);
          },
        ) || (() => {});
      } catch (error) {
        subscription.active = false;
        subscriptions.delete(chatId);
        onError(chatId, error);
      }
    });
  }

  function cleanup() {
    if (disposed) return;
    disposed = true;
    for (const subscription of subscriptions.values()) {
      subscription.active = false;
      subscription.unsubscribe();
    }
    subscriptions.clear();
  }

  return { reconcile, cleanup };
}
