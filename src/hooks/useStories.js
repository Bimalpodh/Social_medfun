import { useState, useEffect } from 'react';
import { collection, query, onSnapshot, where, Timestamp } from 'firebase/firestore';
import { db } from '../services/firebase';
import { useAuth } from './useAuth';
import { aggregateStories } from '../services/storyService';

const getExpiryMillis = (expiresAt) => {
  if (expiresAt?.toMillis) return expiresAt.toMillis();
  if (expiresAt?.toDate) return expiresAt.toDate().getTime();
  return new Date(expiresAt).getTime();
};

/**
 * Hook to manage real-time Story synchronization.
 * Uses Firestore onSnapshot to ensure the UI stays in perfect sync with the DB.
 */
export function useStories() {
  const { currentUser } = useAuth();
  const currentUserId = currentUser?.id || currentUser?.uid;
  const currentUserAvatar = currentUser?.profileImage || currentUser?.avatar;
  const [storyState, setStoryState] = useState({
    userId: null,
    stories: [],
    loading: true,
    error: null
  });

  useEffect(() => {
    if (!currentUserId) return undefined;

    let active = true;
    let rawStories = [];
    let expirationTimer;

    // Initial timestamp for filtering (only show active stories)
    const now = Timestamp.now();
    const storiesRef = collection(db, 'stories');
    
    const q = query(
      storiesRef, 
      where('expiresAt', '>', now)
    );

    const updateStories = () => {
      if (!active) return;

      const currentTime = Date.now();
      const activeStories = rawStories.filter(
        (story) => getExpiryMillis(story.expiresAt) > currentTime
      );
      let aggregated = aggregateStories(activeStories);
      const userHasStories = aggregated.find((user) => user.id === currentUserId);

      if (!userHasStories) {
        aggregated.unshift({
          id: currentUserId,
          username: "Your Story",
          avatar: currentUserAvatar,
          isCurrentUser: true,
          items: []
        });
      } else {
        const others = aggregated.filter((user) => user.id !== currentUserId);
        userHasStories.isCurrentUser = true;
        aggregated = [userHasStories, ...others];
      }

      setStoryState({
        userId: currentUserId,
        stories: aggregated,
        loading: false,
        error: null
      });

      const nextExpiry = activeStories.reduce((nearest, story) => {
        const expiry = getExpiryMillis(story.expiresAt);
        return expiry < nearest ? expiry : nearest;
      }, Infinity);

      if (Number.isFinite(nextExpiry)) {
        expirationTimer = setTimeout(
          updateStories,
          Math.max(1, nextExpiry - currentTime + 1)
        );
      }
    };

    const unsubscribe = onSnapshot(q, (snapshot) => {
      rawStories = snapshot.docs.map((storyDoc) => ({
        id: storyDoc.id,
        ...storyDoc.data({ serverTimestamps: 'estimate' })
      }));
      clearTimeout(expirationTimer);
      updateStories();
    }, (error) => {
      if (!active) return;
      console.error("Critical Signal Sync Error:", error);
      setStoryState({
        userId: currentUserId,
        stories: [],
        loading: false,
        error
      });
    });

    return () => {
      active = false;
      clearTimeout(expirationTimer);
      unsubscribe();
    };
  }, [currentUserId, currentUserAvatar]);

  if (!currentUserId) return { stories: [], loading: false, error: null };
  if (storyState.userId !== currentUserId) {
    return { stories: [], loading: true, error: null };
  }

  return {
    stories: storyState.stories,
    loading: storyState.loading,
    error: storyState.error
  };
}
