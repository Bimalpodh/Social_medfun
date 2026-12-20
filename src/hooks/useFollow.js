import { useCallback, useEffect, useRef, useState } from 'react';
import { followUser, unfollowUser } from '../services/followService';
import { useAuth } from './useAuth';

export function useFollow(targetUserId) {
  const { currentUser } = useAuth();
  const currentUserId = currentUser?.uid || currentUser?.id || null;
  const identityKey = JSON.stringify([currentUserId, targetUserId || null]);

  const [operation, setOperation] = useState(null);
  const [optimisticState, setOptimisticState] = useState(null);
  const [errorState, setErrorState] = useState(null);
  const operationRef = useRef(null);
  const mountedRef = useRef(false);
  const currentIdentityRef = useRef(null);

  const isFollowingDB = Boolean(currentUser?.following?.includes(targetUserId));
  const isFollower = Boolean(currentUser?.followers?.includes(targetUserId));
  const optimisticForTarget = optimisticState?.identityKey === identityKey
    ? optimisticState
    : null;
  const isFollowing = optimisticForTarget && optimisticForTarget.phase !== 'confirmed'
    ? optimisticForTarget.value
    : isFollowingDB;
  const error = errorState?.identityKey === identityKey ? errorState.message : null;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (operationRef.current) operationRef.current.cancelled = true;
    };
  }, []);

  useEffect(() => {
    currentIdentityRef.current = identityKey;

    setOptimisticState((previous) =>
      previous?.identityKey === identityKey ? previous : null,
    );
    setErrorState((previous) =>
      previous?.identityKey === identityKey ? previous : null,
    );

    return () => {
      if (operationRef.current?.identityKey === identityKey) {
        operationRef.current.cancelled = true;
      }
    };
  }, [identityKey]);

  useEffect(() => {
    if (optimisticForTarget?.phase !== 'succeeded'
      || optimisticForTarget.value !== isFollowingDB) {
      return;
    }

    setOptimisticState((previous) =>
      previous === optimisticForTarget
        ? { ...previous, phase: 'confirmed' }
        : previous,
    );
  }, [identityKey, isFollowingDB, optimisticForTarget]);

  const handleFollowToggle = useCallback(async () => {
    if (!currentUserId || !targetUserId) {
      return { status: 'ignored', succeeded: false };
    }
    if (currentUserId === targetUserId) {
      return { status: 'ignored', succeeded: false };
    }
    if (operationRef.current) {
      return { status: 'busy', succeeded: false };
    }

    const shouldFollow = !isFollowing;
    const nextOperation = {
      identityKey,
      cancelled: false,
    };
    operationRef.current = nextOperation;
    setOperation(nextOperation);
    setErrorState(null);
    setOptimisticState({
      identityKey,
      value: shouldFollow,
      phase: 'pending',
    });

    try {
      const result = shouldFollow
        ? await followUser(currentUserId, targetUserId)
        : await unfollowUser(currentUserId, targetUserId);

      if (nextOperation.cancelled
        || !mountedRef.current
        || currentIdentityRef.current !== identityKey) {
        return { status: 'stale', succeeded: false };
      }

      setOptimisticState((previous) =>
        previous?.identityKey === identityKey
          ? { ...previous, phase: 'succeeded' }
          : previous,
      );
      return {
        status: result?.status || (shouldFollow ? 'followed' : 'unfollowed'),
        succeeded: true,
      };
    } catch (operationError) {
      const alreadyFollowing = operationError?.code === 'already-following';
      const alreadyNotFollowing = operationError?.code === 'already-not-following';
      const isAlreadyState = alreadyFollowing || alreadyNotFollowing;

      if (nextOperation.cancelled
        || !mountedRef.current
        || currentIdentityRef.current !== identityKey) {
        return { status: 'stale', succeeded: false };
      }

      if (isAlreadyState) {
        setOptimisticState({
          identityKey,
          value: alreadyFollowing,
          phase: 'succeeded',
        });
      } else {
        setOptimisticState(null);
        setErrorState({
          identityKey,
          message: 'Could not update follow status. Please try again.',
        });
        console.error('Failed to update follow status:', operationError);
      }

      return {
        status: alreadyFollowing
          ? 'already-following'
          : alreadyNotFollowing
            ? 'already-not-following'
            : 'failed',
        succeeded: false,
      };
    } finally {
      if (operationRef.current === nextOperation) {
        operationRef.current = null;
      }
      if (mountedRef.current) {
        setOperation((previous) => previous === nextOperation ? null : previous);
      }
    }
  }, [currentUserId, identityKey, isFollowing, targetUserId]);

  return {
    isFollowing,
    isFollower,
    isMutual: isFollowing && isFollower,
    handleFollowToggle,
    loading: operation !== null,
    error,
  };
}
