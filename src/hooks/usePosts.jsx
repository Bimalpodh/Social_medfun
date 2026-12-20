import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { subscribeToPostsPage } from '../services/postService';

const getCreatedAtMillis = (createdAt) => {
  if (createdAt?.toMillis) return createdAt.toMillis();
  if (createdAt?.toDate) return createdAt.toDate().getTime();

  const parsedDate = new Date(createdAt).getTime();
  return Number.isNaN(parsedDate) ? 0 : parsedDate;
};

const getCursorKey = (document) => {
  if (!document) return null;

  const createdAt = document.get('createdAt');
  return `${document.id}:${getCreatedAtMillis(createdAt)}`;
};

/**
 * Keeps loaded feed pages synchronized while fetching more pages on demand.
 */
export const usePosts = (pageSize = 5) => {
  const [feedState, setFeedState] = useState({
    key: null,
    pages: [],
    loading: true,
    loadingMore: false,
    error: null
  });
  const [refreshKey, setRefreshKey] = useState(0);
  const pageCursors = useRef([]);
  const pageCount = useRef(0);
  const loadingMoreRef = useRef(false);
  const attachPageRef = useRef(null);
  const feedKey = `${pageSize}:${refreshKey}`;
  const activeFeedState = feedState.key === feedKey
    ? feedState
    : { pages: [], loading: true, loadingMore: false, error: null };
  const { pages, loading, loadingMore, error } = activeFeedState;

  useEffect(() => {
    let active = true;
    const pageUnsubscribers = new Map();
    const listenerTokens = new Map();
    pageCursors.current = [];
    pageCount.current = 1;
    loadingMoreRef.current = false;

    const attachPage = (pageIndex, startAfterDocument) => {
      pageUnsubscribers.get(pageIndex)?.();

      const token = {};
      listenerTokens.set(pageIndex, token);

      const unsubscribe = subscribeToPostsPage(
        startAfterDocument,
        pageSize,
        (pagePosts, lastVisible) => {
          if (!active || listenerTokens.get(pageIndex) !== token) return;

          const previousCursorKey = getCursorKey(pageCursors.current[pageIndex]);
          const nextCursorKey = getCursorKey(lastVisible);
          pageCursors.current[pageIndex] = lastVisible;

          setFeedState((currentState) => {
            const currentPages = currentState.key === feedKey ? currentState.pages : [];
            const nextPages = lastVisible
              ? [...currentPages]
              : currentPages.slice(0, pageIndex + 1);
            nextPages[pageIndex] = {
              posts: pagePosts,
              lastVisible,
              hasMore: pagePosts.length === pageSize
            };
            return {
              key: feedKey,
              pages: nextPages,
              loading: false,
              loadingMore: pageIndex > 0
                ? false
                : currentState.key === feedKey && currentState.loadingMore,
              error: null
            };
          });

          if (pageIndex > 0) {
            loadingMoreRef.current = false;
          }

          if (!lastVisible && pageIndex + 1 < pageCount.current) {
            for (let index = pageIndex + 1; index < pageCount.current; index += 1) {
              pageUnsubscribers.get(index)?.();
              pageUnsubscribers.delete(index);
              listenerTokens.delete(index);
              pageCursors.current[index] = null;
            }
            pageCount.current = pageIndex + 1;
          } else if (
            nextCursorKey !== previousCursorKey
            && pageIndex + 1 < pageCount.current
          ) {
            attachPage(pageIndex + 1, lastVisible);
          }
        },
        (listenerError) => {
          if (!active || listenerTokens.get(pageIndex) !== token) return;

          console.error("Feed listener error:", listenerError);
          loadingMoreRef.current = false;
          setFeedState((currentState) => {
            const current = currentState.key === feedKey
              ? currentState
              : { key: feedKey, pages: [], loading: true, loadingMore: false };
            return {
              ...current,
              loading: false,
              loadingMore: false,
              error: "Failed to synchronize signals."
            };
          });
        }
      );

      pageUnsubscribers.set(pageIndex, unsubscribe);
    };

    attachPageRef.current = attachPage;
    attachPage(0, null);

    return () => {
      active = false;
      pageUnsubscribers.forEach((unsubscribe) => unsubscribe());
      pageUnsubscribers.clear();
      listenerTokens.clear();
      pageCursors.current = [];
      pageCount.current = 0;
      attachPageRef.current = null;
    };
  }, [feedKey, pageSize]);

  const posts = useMemo(() => {
    const uniquePosts = new Map();
    pages.forEach((page) => {
      page.posts.forEach((post) => uniquePosts.set(post.id, post));
    });

    return Array.from(uniquePosts.values()).sort(
      (left, right) => getCreatedAtMillis(right.createdAt) - getCreatedAtMillis(left.createdAt)
    );
  }, [pages]);

  const hasMore = pages.length === 0 || Boolean(pages[pages.length - 1]?.hasMore);

  const loadMore = useCallback(() => {
    if (loading || loadingMoreRef.current || !hasMore || pages.length === 0) return;

    const nextPageIndex = pages.length;
    const startAfterDocument = pageCursors.current[nextPageIndex - 1];
    if (!startAfterDocument || !attachPageRef.current) return;

    loadingMoreRef.current = true;
    pageCount.current = nextPageIndex + 1;
    setFeedState((currentState) => currentState.key === feedKey
      ? { ...currentState, loadingMore: true, error: null }
      : currentState);
    attachPageRef.current(nextPageIndex, startAfterDocument);
  }, [feedKey, hasMore, loading, pages.length]);

  const refresh = useCallback(() => {
    setRefreshKey((currentKey) => currentKey + 1);
  }, []);

  return { 
    posts, 
    loading, 
    loadingMore, 
    error, 
    hasMore, 
    loadMore,
    refresh
  };
};
