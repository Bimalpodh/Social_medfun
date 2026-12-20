import React, { useState, useEffect, useRef } from "react";
import { MoreVertical, Trash2, EyeOff } from "lucide-react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { deleteComment, hideComment } from "../../services/commentService";
import { formatDistanceToNowStrict } from "date-fns";
import { getAvatarFallback } from "../../services/userService";
import ReliableImage from "../Utils/ReliableImage";

const MotionDiv = motion.div;

export default function CommentItem({ comment, currentUser, postOwnerId, isPostOwner }) {
  const shouldReduceMotion = useReducedMotion();
  const [showMenu, setShowMenu] = useState(false);
  const menuRef = useRef(null);

  // Close menu when clicking outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setShowMenu(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Safety/Auth validation
  const isCommentOwner = currentUser?.id === comment.userId;
  const canDelete = isCommentOwner || isPostOwner;
  const canHide = isPostOwner && !comment.isHidden;

  const handleDelete = async () => {
    if (!canDelete) return;
    try {
      await deleteComment(comment.id, comment.postId || postOwnerId);
      setShowMenu(false);
    } catch (error) {
      console.error("Failed to delete", error);
    }
  };

  const handleHide = async () => {
    if (!canHide) return;
    try {
      await hideComment(comment.id);
      setShowMenu(false);
    } catch (error) {
      console.error("Failed to hide", error);
    }
  };

  let commentTime = "just now";
  try {
    if (comment.createdAt) {
      const date = comment.createdAt.toDate ? comment.createdAt.toDate() : new Date(comment.createdAt);
      commentTime = formatDistanceToNowStrict(date, { addSuffix: true });
    }
  } catch {
    commentTime = "just now";
  }

  // ** Step 4 Logic: Conditional Rendering for Hidden Comments **
  // If a comment is hidden, non-owners shouldn't even see this component render (handled in parent).
  // But if that check fails, or for post owners, we render it conditionally.
  if (comment.isHidden && !isPostOwner) {
    return null; // Safety net
  }

  return (
    <MotionDiv
      initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.18 }}
      className={`group relative flex gap-3 ${comment.isHidden ? "opacity-60 grayscale" : ""}`}
    >
      <ReliableImage
        src={comment.user?.avatar || comment.user?.profileImage || getAvatarFallback(comment.user?.username || comment.userId)} 
        alt={comment.user?.name || "Player"} 
        fallbackSrc="/c.jpg"
        fallbackKind="avatar"
        className="h-8 w-8 shrink-0 rounded-full border border-[var(--color-accent-primary)]/25 bg-[var(--color-background-primary)] object-cover transition-colors group-hover:border-[var(--color-accent-primary)]/60"
      />
      
      <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm border border-[var(--color-border)] bg-[var(--color-background-primary)]/70 p-3 transition-colors group-hover:border-[var(--color-accent-primary)]/25">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <span className="text-sm font-semibold tracking-wide text-[var(--color-text-primary)]">
            {comment.user?.name || "Player"}
            {comment.isHidden && (
              <span className="ml-2 rounded border border-[var(--color-accent-primary)]/20 bg-[rgba(214,183,122,0.08)] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[var(--color-accent-primary)]">
                Hidden
              </span>
            )}
          </span>
          <span className="text-xs text-[var(--color-text-muted)]">{commentTime}</span>
        </div>
        <p className="whitespace-pre-wrap break-words text-sm leading-6 text-[var(--color-text-secondary)]">
          {comment.isHidden ? <span className="italic">This comment was hidden by the post owner.</span> : comment.text}
        </p>
      </div>
      
      {/* 3-Dot Menu */}
      {(canDelete || canHide) && (
        <div className="relative flex items-center" ref={menuRef}>
          <button 
            type="button"
            onClick={() => setShowMenu(!showMenu)}
            aria-label="Comment options"
            aria-expanded={showMenu}
            className="grid h-9 w-9 place-items-center rounded-full text-[var(--color-text-muted)] opacity-70 transition-colors hover:bg-[var(--color-background-secondary)] hover:text-[var(--color-accent-primary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent-primary)] sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          <AnimatePresence>
            {showMenu && (
              <MotionDiv
                initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.12 }}
                role="group"
                className="app-card absolute right-0 top-8 z-10 w-36 overflow-hidden rounded-xl shadow-xl"
              >
                {canDelete && (
                  <button 
                    type="button"
                    onClick={handleDelete}
                    className="flex w-full items-center gap-2 border-b border-[var(--color-border)] px-3 py-2.5 text-left text-sm font-medium text-[var(--color-error)] transition-colors hover:bg-[var(--color-background-secondary)]"
                  >
                    <Trash2 className="w-4 h-4" /> Delete
                  </button>
                )}
                {canHide && (
                  <button 
                    type="button"
                    onClick={handleHide}
                    className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-medium text-[var(--color-accent-primary)] transition-colors hover:bg-[var(--color-background-secondary)]"
                  >
                    <EyeOff className="w-4 h-4" /> Hide
                  </button>
                )}
              </MotionDiv>
            )}
          </AnimatePresence>
        </div>
      )}
    </MotionDiv>
  );
}
