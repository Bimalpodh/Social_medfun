import { db } from "./firebase";
import { 
  collection,
  doc, 
  setDoc,
  updateDoc,
  getDoc,
  onSnapshot,
  arrayUnion,
  arrayRemove,
  documentId,
  query,
  where
} from "firebase/firestore";

const COLLECTION_NAME = "savedPosts";

export const savePost = async (userId, postId) => {
  const docRef = doc(db, COLLECTION_NAME, userId);
  // merge: true ensures we don't overwrite the document if it already exists
  await setDoc(docRef, {
    userId,
    postIds: arrayUnion(postId)
  }, { merge: true });
};

export const unsavePost = async (userId, postId) => {
  const docRef = doc(db, COLLECTION_NAME, userId);
  await updateDoc(docRef, {
    postIds: arrayRemove(postId)
  });
};

export const subscribeToSavedPostIds = (userId, callback) => {
  if (!userId) return () => {};
  
  const docRef = doc(db, COLLECTION_NAME, userId);
  
  return onSnapshot(docRef, (snapshot) => {
    if (snapshot.exists()) {
      const data = snapshot.data();
      callback(data.postIds || []);
    } else {
      callback([]);
    }
  }, (error) => {
    console.error("Error subscribing to saved posts:", error);
  });
};

export const subscribeToSavedPosts = (userId, callback, onError) => {
  if (!userId) return () => {};

  const savedPostsRef = doc(db, COLLECTION_NAME, userId);
  let active = true;
  let activeIds = [];
  let idsKey = null;
  let groupsGeneration = 0;
  let postGroups = [];
  let receivedGroups = new Set();
  let postUnsubscribers = [];

  const emitPosts = () => {
    const postsById = new Map();
    postGroups.flat().forEach((post) => postsById.set(post.id, post));
    const posts = Array.from(postsById.values()).sort((left, right) => {
      const timeLeft = left.createdAt?.toMillis ? left.createdAt.toMillis() : 0;
      const timeRight = right.createdAt?.toMillis ? right.createdAt.toMillis() : 0;
      return timeRight - timeLeft;
    });
    callback(activeIds, posts, receivedGroups.size < postGroups.length);
  };

  const subscribeToPostGroups = (postIds) => {
    const nextIdsKey = JSON.stringify(postIds);
    if (nextIdsKey === idsKey) return;

    postUnsubscribers.forEach((unsubscribe) => unsubscribe());
    postUnsubscribers = [];
    idsKey = nextIdsKey;
    groupsGeneration += 1;
    const currentGeneration = groupsGeneration;
    activeIds = postIds;

    const chunks = [];
    for (let index = 0; index < postIds.length; index += 30) {
      chunks.push(postIds.slice(index, index + 30));
    }

    postGroups = chunks.map(() => []);
    receivedGroups = new Set();
    if (chunks.length === 0) {
      callback(activeIds, [], false);
      return;
    }

    callback(activeIds, [], true);
    chunks.forEach((chunk, index) => {
      const postsQuery = query(
        collection(db, "posts"),
        where(documentId(), "in", chunk)
      );

      const unsubscribe = onSnapshot(postsQuery, (snapshot) => {
        if (!active || currentGeneration !== groupsGeneration) return;
        postGroups[index] = snapshot.docs.map((postDoc) => ({
          id: postDoc.id,
          ...postDoc.data({ serverTimestamps: "estimate" })
        }));
        receivedGroups.add(index);
        emitPosts();
      }, (error) => {
        if (!active || currentGeneration !== groupsGeneration) return;
        console.error("Error subscribing to saved posts:", error);
        onError?.(error);
      });

      postUnsubscribers.push(unsubscribe);
    });
  };

  const unsubscribeSavedIds = onSnapshot(savedPostsRef, (snapshot) => {
    if (!active) return;
    subscribeToPostGroups(snapshot.exists() ? snapshot.data().postIds || [] : []);
  }, (error) => {
    if (!active) return;
    console.error("Error subscribing to saved post IDs:", error);
    onError?.(error);
  });

  return () => {
    active = false;
    groupsGeneration += 1;
    unsubscribeSavedIds();
    postUnsubscribers.forEach((unsubscribe) => unsubscribe());
  };
};

export const getPopulatedSavedPosts = async (postIds) => {
  if (!postIds || postIds.length === 0) return [];
  
  const posts = [];
  // Use Promise.all to fetch missing/deleted posts safely
  const promises = postIds.map(id => getDoc(doc(db, "posts", id)));
  const results = await Promise.all(promises);
  
  results.forEach(snap => {
    if (snap.exists()) {
      posts.push({ id: snap.id, ...snap.data() });
    }
  });
  
  // Optional: keep them naturally ordered by newest first globally
  return posts.sort((a, b) => {
    const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
    const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
    return timeB - timeA;
  });
};
