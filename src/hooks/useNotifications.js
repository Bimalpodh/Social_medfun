import { useState, useEffect } from 'react';
import { collection, query, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from '../services/firebase';
import { useAuth } from './useAuth';
import { markNotificationRead } from '../services/notificationService';
import { useCallback } from 'react';

export function useNotifications() {
  const { currentUser } = useAuth();
  const userId = currentUser?.uid || currentUser?.id;
  const [notificationState, setNotificationState] = useState({
    userId: null,
    notifications: [],
    loading: true,
    error: null
  });

  useEffect(() => {
    if (!userId) return undefined;

    let active = true;
    const notificationsRef = collection(db, 'users', userId, 'notifications');
    const q = query(notificationsRef, orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      if (!active) return;

      const notifs = [];
      snapshot.forEach((doc) => {
        notifs.push({ id: doc.id, ...doc.data() });
      });
      setNotificationState({
        userId,
        notifications: notifs,
        loading: false,
        error: null
      });
    }, (error) => {
      if (!active) return;

      console.error("Error fetching notifications:", error);
      setNotificationState({
        userId,
        notifications: [],
        loading: false,
        error: "Failed to synchronize notifications."
      });
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [userId]);

  const markAsRead = useCallback((notificationId) => {
    if (!userId) return Promise.resolve();
    return markNotificationRead(userId, notificationId);
  }, [userId]);

  const currentState = notificationState.userId === userId
    ? notificationState
    : { notifications: [], loading: Boolean(userId), error: null };

  return {
    notifications: userId ? currentState.notifications : [],
    unreadCount: userId
      ? currentState.notifications.filter((notification) => !notification.read).length
      : 0,
    loading: userId ? currentState.loading : false,
    error: userId ? currentState.error : null,
    markAsRead
  };
}
