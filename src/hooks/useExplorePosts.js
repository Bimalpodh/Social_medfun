import { useState, useEffect, useMemo } from 'react';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../services/firebase';

export function useExplorePosts() {
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const postsQuery = query(
      collection(db, 'posts'),
      orderBy('createdAt', 'desc'),
      limit(60)
    );

    const unsubscribe = onSnapshot(postsQuery, (snapshot) => {
      const livePosts = snapshot.docs
        .map((postDoc) => {
          const data = postDoc.data({ serverTimestamps: 'estimate' });
          return {
            id: postDoc.id,
            ...data,
            image: data.mediaUrl || data.image || data.imageUrl || null,
            caption: data.caption || data.text || '',
            user: data.username || data.user?.username || 'Unknown',
            likes: Array.isArray(data.likes) ? data.likes.length : 0,
            comments: data.commentsCount || 0,
            category: data.category || (data.mediaType === 'video' ? 'clips' : 'all'),
            aspect: data.mediaType === 'video' ? 'aspect-[9/16]' : 'aspect-square'
          };
        })
        .filter((post) => post.image && post.visibility !== 'private');

      setPosts(livePosts);
      setError(null);
      setLoading(false);
    }, (listenerError) => {
      console.error('Explore posts listener error:', listenerError);
      setError('Failed to synchronize explore posts.');
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const filteredPosts = useMemo(() => {
    let result = posts;

    if (activeCategory !== 'all') {
      result = result.filter((post) => post.category === activeCategory);
    }

    if (searchQuery.trim()) {
      const lowerQuery = searchQuery.toLowerCase();
      result = result.filter((post) => (
        post.caption.toLowerCase().includes(lowerQuery)
        || post.user.toLowerCase().includes(lowerQuery)
      ));
    }

    return result;
  }, [posts, searchQuery, activeCategory]);

  return {
    searchQuery,
    setSearchQuery,
    activeCategory,
    setActiveCategory,
    filteredPosts,
    loading,
    error
  };
}
