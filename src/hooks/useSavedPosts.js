import { useState, useEffect, useCallback } from 'react';
import { useAuth } from './useAuth';
import { savePost, unsavePost, subscribeToSavedPosts } from '../services/savedService';

export function useSavedPosts() {
  const { currentUser } = useAuth();
  const userId = currentUser?.id || currentUser?.uid;
  const [savedState, setSavedState] = useState({
    userId: null,
    savedIds: [],
    savedPosts: [],
    loading: true,
    error: null
  });

  useEffect(() => {
    if (!userId) return undefined;

    let active = true;
    const unsubscribe = subscribeToSavedPosts(userId, (ids, posts, isLoading) => {
      if (!active) return;
      setSavedState({
        userId,
        savedIds: ids,
        savedPosts: posts,
        loading: isLoading,
        error: null
      });
    }, (listenerError) => {
      if (!active) return;
      setSavedState((currentState) => currentState.userId === userId
        ? { ...currentState, loading: false, error: listenerError }
        : currentState);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [userId]);

  const currentState = savedState.userId === userId
    ? savedState
    : { savedIds: [], savedPosts: [], loading: Boolean(userId), error: null };
  const { savedIds, savedPosts, loading, error } = currentState;

  const toggleSave = useCallback(async (postId) => {
    if (!currentUser) return;
    const uid = currentUser.id || currentUser.uid;
    const isSavedAlready = savedIds.includes(postId);
    
    try {
      if (isSavedAlready) {
        await unsavePost(uid, postId);
      } else {
        await savePost(uid, postId);
      }
    } catch (err) {
      console.error("Failed to toggle save", err);
    }
  }, [currentUser, savedIds]);

  const isSaved = useCallback((postId) => savedIds.includes(postId), [savedIds]);

  return { savedIds, savedPosts, toggleSave, isSaved, loading, error };
}
