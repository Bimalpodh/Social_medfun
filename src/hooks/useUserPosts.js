import { useState, useEffect } from 'react';
import { db } from '../services/firebase';
import { collection, query, where, orderBy, onSnapshot } from 'firebase/firestore';

/**
 * Real-time hook that fetches a user's posts from Firestore.
 * Normalizes the data to always return { mediaUrl, mediaType } for UI consistency.
 */
export function useUserPosts(userId) {
  const [postState, setPostState] = useState({
    userId: null,
    posts: [],
    loading: true,
    error: null
  });

  useEffect(() => {
    if (!userId || userId === 'guest') return undefined;

    let active = true;
    const q = query(
      collection(db, 'posts'),
      where('userId', '==', userId),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        if (!active) return;
        const userPosts = snapshot.docs.map((doc) => {
          const data = doc.data();
          return {
            id: doc.id,
            ...data,
            // Normalize legacy "image" field to "mediaUrl" for backward compatibility
            mediaUrl: data.mediaUrl || data.image || data.imageUrl || null,
            mediaType: data.mediaType || (data.image || data.imageUrl ? 'image' : null),
          };
        });
        setPostState({
          userId,
          posts: userPosts,
          loading: false,
          error: null
        });
      },
      (err) => {
        if (!active) return;
        console.error('Error fetching user posts:', err);
        setPostState({
          userId,
          posts: [],
          loading: false,
          error: err
        });
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [userId]);

  if (!userId || userId === 'guest') {
    return { posts: [], loading: false, error: null };
  }

  if (postState.userId !== userId) {
    return { posts: [], loading: true, error: null };
  }

  return postState;
}
