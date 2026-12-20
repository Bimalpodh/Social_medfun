import React, { useCallback, useMemo, useState, useEffect, useRef } from "react";
import { formatDistanceToNowStrict } from "date-fns";
import { Heart, MessageSquare, Share2, Bookmark, Send, Clock3, Loader2 } from "lucide-react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { useSavedPosts } from "../../hooks/useSavedPosts";
import { useAuth } from "../../hooks/useAuth";
import { likePost, addComment, subscribeToComments } from "../../services/postService";
import CommentItem from "./CommentItem";
import { useModal } from "../../hooks/useModal";
import MediaModal from "./MediaModal";
import { getAvatarFallback } from "../../services/userService";
import ReliableImage from "../Utils/ReliableImage";

const MotionDiv = motion.div;

function PostCard({ post }) {
  const { currentUser } = useAuth();
  const shouldReduceMotion = useReducedMotion();
  const { isSaved, toggleSave } = useSavedPosts();
  const saved = isSaved(post.id);
  const { isOpen, openModal, closeModal } = useModal();

  // Derive from Firestore data directly
  const isLiked = post.likes?.includes(currentUser?.id || currentUser?.uid) || false;
  const likesCount = post.likes?.length || 0;
  
  const [isCommentsOpen, setIsCommentsOpen] = useState(false);
  const [newComment, setNewComment] = useState("");
  const [isPostingComment, setIsPostingComment] = useState(false);
  const [isLiking, setIsLiking] = useState(false);
  const likePending = useRef(false);
  
  const [comments, setComments] = useState([]);

  useEffect(() => {
    let unsubscribe;
    if (isCommentsOpen) {
      unsubscribe = subscribeToComments(post.id, (data) => {
        setComments(data);
      });
    }
    return () => {
      if (unsubscribe) unsubscribe();
    }
  }, [isCommentsOpen, post.id]);

  const onToggleLike = useCallback(async () => {
    if (!currentUser || likePending.current) return;

    likePending.current = true;
    setIsLiking(true);
    try {
      await likePost(post.id, currentUser.id || currentUser.uid, isLiked);
    } catch (e) {
      console.error("Failed to toggle like:", e);
    } finally {
      likePending.current = false;
      setIsLiking(false);
    }
  }, [post.id, currentUser, isLiked]);

  const onCommentToggle = useCallback(() => {
    setIsCommentsOpen(prev => !prev);
  }, []);

  const handlePostComment = useCallback(async (e) => {
    e.preventDefault();
    if (!newComment.trim() || !currentUser || isPostingComment) return;

    try {
      setIsPostingComment(true);
      await addComment(post.id, {
        userId: currentUser.id || currentUser.uid,
        user: { 
          name: currentUser.name || "Player", 
          avatar: currentUser.profileImage || currentUser.avatar || getAvatarFallback(currentUser.username || currentUser.id || currentUser.uid)
        },
        text: newComment
      });
      setNewComment("");
    } catch(err) {
      console.error("Failed to post comment", err);
    } finally {
      setIsPostingComment(false);
    }
  }, [newComment, currentUser, post.id, isPostingComment]);

  const onShare = useCallback(() => {
    console.log("share", post.id);
  }, [post.id]);

  const formattedTime = useMemo(() => {
    try {
      if (!post.createdAt && !post.timestamp) return "just now";
      const date = post.createdAt?.toDate ? post.createdAt.toDate() : new Date(post.createdAt || post.timestamp);
      return formatDistanceToNowStrict(date, { addSuffix: true });
    } catch {
      return "just now";
    }
  }, [post.createdAt, post.timestamp]);

  const authorName = post.username || post.author?.name || "Anonymous";
  const authorAvatar = post.userAvatar || post.userProfileImage || post.avatar || post.author?.avatar || getAvatarFallback(post.username || post.userId);

  return (
    <article className="app-card group/card overflow-hidden rounded-2xl transition-colors hover:border-[var(--color-accent-primary)]/35">
      <div className="p-4 sm:p-5 lg:p-6">
        {/* Header */}
        <div className="flex items-center gap-3">
          <ReliableImage
            src={authorAvatar}
            alt={`${authorName} avatar`}
            fallbackSrc="/c.jpg"
            fallbackKind="avatar"
            className="h-11 w-11 shrink-0 rounded-full border border-[var(--color-accent-primary)]/30 bg-[var(--color-background-secondary)] object-cover sm:h-12 sm:w-12"
            loading="lazy"
            decoding="async"
          />
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <h2 className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
                {authorName}
              </h2>
              {authorName.includes("Neon") && (
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent-primary)]"
                />
              )}
              {post.author?.username && (
                <span className="truncate text-xs text-[var(--color-text-muted)]">
                  @{post.author.username}
                </span>
              )}
            </div>
            <div className="mt-1 flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
              <Clock3 className="h-3 w-3" aria-hidden="true" />
              <time>{formattedTime}</time>
            </div>
          </div>
        </div>

        {/* Content */}
        {(post.caption || post.text) && (
          <div className="mt-5 max-w-[68ch] break-words text-sm leading-7 text-[var(--color-text-primary)] [overflow-wrap:anywhere] sm:text-[0.95rem]">
            <p className="whitespace-pre-wrap">{post.caption || post.text}</p>
          </div>
        )}

        {/* Media */}
        {post.mediaUrl && (
          <button
             type="button"
             aria-label={`Open ${post.mediaType === 'video' ? 'video' : 'image'} in media viewer`}
             className="group/media relative z-0 mt-5 flex w-full cursor-zoom-in items-center justify-center overflow-hidden rounded-xl border border-[var(--color-border)] bg-[var(--color-background-primary)] sm:rounded-2xl"
             onClick={() => openModal()}
          >
            {post.mediaType === 'video' ? (
              <>
                <video
                  src={post.mediaUrl}
                  preload="metadata"
                  playsInline
                  className="aspect-[4/3] max-h-[min(72vh,44rem)] w-full object-contain"
                />
                {/* Play Button Indicator for Video */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full border border-white/25 bg-black/45 text-white/90 backdrop-blur-md transition-colors group-hover/media:border-[var(--champagne)]/70 group-hover/media:bg-black/65 sm:h-16 sm:w-16">
                    <div className="w-0 h-0 border-t-[10px] border-t-transparent border-l-[16px] border-l-white border-b-[10px] border-b-transparent ml-1"></div>
                  </div>
                </div>
              </>
            ) : (
              <ReliableImage
                src={post.mediaUrl}
                alt={post.caption || "Post content"}
                fallbackSrc="/av.jpg"
                fallbackKind="media"
                className="aspect-[4/3] max-h-[min(72vh,44rem)] w-full object-contain"
                loading="lazy"
                decoding="async"
                draggable={false}
              />
            )}
          </button>
        )}

        {/* Actions */}
        <div className="mt-5 border-t border-[var(--color-border)]/70 pt-3">
          <div className="flex items-center justify-between gap-2 z-10 relative">
            <div className="flex items-center gap-1 sm:gap-2">
              <button
                type="button"
                aria-label={isLiked ? "Unlike post" : "Like post"}
                aria-pressed={isLiked}
                onClick={onToggleLike}
                disabled={isLiking || !currentUser}
                className={`inline-flex min-h-10 items-center gap-2 rounded-xl border px-2.5 text-sm font-semibold transition-[background-color,border-color,color,transform] active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-primary)]/60 motion-reduce:active:transform-none sm:px-3 ${
                  isLiked
                    ? "border-[var(--color-accent-primary)]/25 bg-[rgba(214,183,122,0.1)] text-[var(--color-accent-primary)]"
                    : "border-transparent text-[var(--color-text-secondary)] hover:border-[var(--color-border)] hover:bg-[var(--color-background-secondary)] hover:text-[var(--color-accent-primary)]"
                }`}
              >
                <Heart className={`h-4 w-4 transition-transform duration-200 ${isLiked ? "scale-105 fill-[var(--champagne)] text-[var(--champagne)]" : ""}`} aria-hidden="true" />
                <span>{likesCount}</span>
              </button>

              <button
                type="button"
                onClick={onCommentToggle}
                aria-label={isCommentsOpen ? "Close comments" : "View comments"}
                aria-expanded={isCommentsOpen}
                className={`inline-flex min-h-10 items-center gap-2 rounded-xl border px-2.5 text-sm font-semibold transition-[background-color,border-color,color,transform] active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-primary)]/60 motion-reduce:active:transform-none sm:px-3 ${
                  isCommentsOpen 
                  ? "border-[var(--color-accent-primary)]/25 bg-[rgba(214,183,122,0.1)] text-[var(--color-accent-primary)]"
                  : "border-transparent text-[var(--color-text-secondary)] hover:border-[var(--color-border)] hover:bg-[var(--color-background-secondary)] hover:text-[var(--color-accent-primary)]"
                }`}
              >
                <MessageSquare className="h-4 w-4" aria-hidden="true" />
                <span>{post.commentsCount ?? 0}</span>
              </button>

              <button
                type="button"
                onClick={onShare}
                aria-label="Share post"
                className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-transparent px-2.5 text-sm font-semibold text-[var(--color-text-secondary)] transition-[background-color,border-color,color,transform] hover:border-[var(--color-border)] hover:bg-[var(--color-background-secondary)] hover:text-[var(--color-accent-primary)] active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-primary)]/60 motion-reduce:active:transform-none sm:px-3"
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
                <span className="hidden sm:inline">Share</span>
              </button>
            </div>

            {/* Save Button */}
            <button
              type="button"
              onClick={() => toggleSave(post.id)}
              aria-label={saved ? "Remove from saved posts" : "Save post"}
              aria-pressed={saved}
              className={`grid h-10 w-10 place-items-center rounded-xl border border-transparent transition-[background-color,border-color,color,transform] active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-primary)]/60 motion-reduce:active:transform-none ${
                saved 
                  ? "bg-[rgba(214,183,122,0.1)] text-[var(--color-accent-primary)]"
                  : "text-[var(--color-text-secondary)] hover:border-[var(--color-border)] hover:bg-[var(--color-background-secondary)] hover:text-[var(--color-accent-primary)]"
              }`}
            >
              <Bookmark className={`h-5 w-5 ${saved ? "fill-[var(--champagne)] text-[var(--champagne)]" : ""}`} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Expandable Comments Section */}
      <AnimatePresence>
        {isCommentsOpen && (
          <MotionDiv
            initial={shouldReduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            animate={shouldReduceMotion ? { opacity: 1 } : { height: "auto", opacity: 1 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.22, ease: "easeInOut" }}
            className="overflow-hidden border-t border-[var(--color-border)] bg-[var(--color-background-secondary)]"
          >
            <div className="space-y-4 p-4 sm:p-5">
              <div className="custom-scrollbar max-h-60 space-y-3 overflow-y-auto pr-2">
                {comments
                  // Filter out hidden comments unless the current user is the post owner
                  .filter(comment => {
                    const isPostOwner = currentUser?.id === post.userId;
                    return !comment.isHidden || isPostOwner;
                  })
                  .map((comment) => (
                    <CommentItem 
                      key={comment.id}
                      comment={comment}
                      currentUser={currentUser}
                      postOwnerId={post.userId}
                      isPostOwner={currentUser?.id === post.userId}
                    />
                ))}
              </div>

              <form onSubmit={handlePostComment} className="flex gap-3 items-center pt-2">
                 <ReliableImage
                    src={currentUser?.profileImage || currentUser?.avatar || getAvatarFallback(currentUser?.username || currentUser?.id || currentUser?.uid)} 
                    alt="Current user" 
                    fallbackSrc="/c.jpg"
                    fallbackKind="avatar"
                    className="h-8 w-8 shrink-0 rounded-full border border-[var(--color-accent-primary)]/30 object-cover"
                  />
                  <div className="group relative min-w-0 flex-1">
                    <input 
                      type="text"
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      placeholder="Write a comment..."
                      aria-label="Write a comment"
                      disabled={isPostingComment}
                      className="h-11 w-full rounded-full border border-[var(--color-border)] bg-[var(--color-background-primary)] pl-4 pr-11 text-sm text-[var(--color-text-primary)] transition-colors placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent-primary)]"
                    />
                    <button 
                      type="submit"
                      disabled={!newComment.trim() || isPostingComment}
                      aria-label="Post comment"
                      title="Post comment"
                      className="absolute right-1 top-1 grid h-9 w-9 place-items-center rounded-full text-[var(--color-accent-primary)] transition-colors hover:bg-[rgba(214,183,122,0.1)] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {isPostingComment ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </button>
                  </div>
              </form>
            </div>
          </MotionDiv>
        )}
      </AnimatePresence>
      {/* Modal Viewer */}
      <MediaModal 
        isOpen={isOpen} 
        onClose={closeModal} 
        post={post} 
      />
    </article>
  );
}

// React.memo to prevent unnecessary re-renders in large feeds
export default React.memo(PostCard);
