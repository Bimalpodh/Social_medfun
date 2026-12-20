import { useState, useEffect, useCallback, useRef } from 'react';
import { getUserProfile, getUserPostsPaginated } from '../services/profileService';

export function useProfile(userId) {
  const [profileData, setProfileData] = useState(null);
  const [userPosts, setUserPosts] = useState([]);
  
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [loadingPosts, setLoadingPosts] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  
  const [lastDoc, setLastDoc] = useState(null);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState(null);
  const paginationRequestRef = useRef(null);

  useEffect(() => {
    let active = true;
    paginationRequestRef.current = null;
    setProfileData(null);
    setUserPosts([]);
    setLastDoc(null);
    setLoadingProfile(Boolean(userId));
    setLoadingPosts(Boolean(userId));
    setLoadingMore(false);
    setHasMore(true);
    setError(null);

    if (!userId) return undefined;

    const loadInitialData = async () => {
      try {
        const nextProfile = await getUserProfile(userId);
        if (!active) return;
        setProfileData(nextProfile);

        if (nextProfile) {
          const { posts, lastVisible } = await getUserPostsPaginated(userId, 9, null);
          if (!active) return;
          setUserPosts(posts);
          setLastDoc(lastVisible);
          setHasMore(posts.length >= 9);
        } else {
          setHasMore(false);
        }
      } catch (err) {
        if (!active) return;
        console.error("Failed to load profile data:", err);
        setError("Failed to load profile data.");
      } finally {
        if (active) {
          setLoadingProfile(false);
          setLoadingPosts(false);
        }
      }
    };

    loadInitialData();

    return () => {
      active = false;
      paginationRequestRef.current = null;
    };
  }, [userId]);

  const loadMorePosts = useCallback(async () => {
    if (!hasMore || paginationRequestRef.current || !userId || !lastDoc) return;

    const requestToken = {};
    paginationRequestRef.current = requestToken;
    setLoadingMore(true);
    setError(null);

    try {
      const { posts, lastVisible } = await getUserPostsPaginated(userId, 9, lastDoc);

      if (paginationRequestRef.current !== requestToken) return;
      setUserPosts(prev => [...prev, ...posts]);
      setLastDoc(lastVisible);
      setHasMore(posts.length >= 9);
    } catch (err) {
      if (paginationRequestRef.current !== requestToken) return;
      console.error("Failed to load more profile posts:", err);
      setError("Failed to load more posts. Please try again.");
    } finally {
      if (paginationRequestRef.current === requestToken) {
        paginationRequestRef.current = null;
        setLoadingMore(false);
      }
    }
  }, [hasMore, userId, lastDoc]);

  return { 
    profileData, 
    userPosts, 
    loadingProfile, 
    loadingPosts, 
    loadingMore, 
    hasMore, 
    loadMorePosts, 
    error 
  };
}
