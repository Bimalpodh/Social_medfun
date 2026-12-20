import { useState, useEffect } from 'react';
import { getUsersByIds } from '../services/userService';

/**
 * Hook to manage fetching and state for a list of users (Followers/Following)
 * @param {Array} userIds - List of UIDs to fetch
 */
export function useFollowList(userIds) {
  const [listState, setListState] = useState({
    key: null,
    users: [],
    loading: true,
    error: null
  });

  // We stringify the userIds array to create a stable dependency.
  // This prevents infinite re-renders if the parent passes a new array reference [] on every render.
  const serializedIds = JSON.stringify(userIds || []);

  useEffect(() => {
    let active = true;
    const fetchUsers = async () => {
      const ids = JSON.parse(serializedIds);
      
      if (!ids || ids.length === 0) return;

      try {
        const data = await getUsersByIds(ids);
        if (active) {
          setListState({
            key: serializedIds,
            users: data,
            loading: false,
            error: null
          });
        }
      } catch (err) {
        if (!active) return;
        console.error("Failed to fetch follow list:", err);
        setListState({
          key: serializedIds,
          users: [],
          loading: false,
          error: "Failed to load users."
        });
      }
    };

    fetchUsers();
    return () => {
      active = false;
    };
  }, [serializedIds]);

  const hasUsers = JSON.parse(serializedIds).length > 0;
  const currentState = listState.key === serializedIds
    ? listState
    : { users: [], loading: hasUsers, error: null };

  return currentState;
}
