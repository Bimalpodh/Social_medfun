import React, { useEffect } from "react";
import { useInView } from "react-intersection-observer";
import PostCard from "../components/post/PostCard";
import StoryBar from "../components/story/StoryBar";
import { usePosts } from "../hooks/usePosts";
import { PostSkeleton } from "../components/Utils/Skeleton";
import { AlertCircle, RefreshCw, Sparkles } from "lucide-react";

export default function Feed() {
  const { posts, loading, loadingMore, error, hasMore, loadMore, refresh } = usePosts(5);
  const { ref, inView } = useInView({
    threshold: 0.5,
    triggerOnce: false,
  });

  // Trigger load more when the observer element enters view
  useEffect(() => {
    if (inView && hasMore && !loading && !loadingMore) {
      loadMore();
    }
  }, [inView, hasMore, loading, loadingMore, loadMore]);

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-20 sm:space-y-6">
      <header className="app-page-heading px-1 pt-2 sm:mb-7">
        <p className="eyebrow">A creative community</p>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1>A little space to share.</h1>
            <p>Good things happen when we slow down and notice.</p>
          </div>
          <span className="hidden sm:inline-flex items-center gap-2 pb-1 text-xs uppercase tracking-[0.18em] text-[#ad9987]">
            <span className="h-px w-8 bg-[#d6b77a]/60" />
            Your daily edit
          </span>
        </div>
      </header>

      {/* Stories Section */}
      <StoryBar />

      {/* Initial Loading State */}
      {loading && (
        <div className="space-y-6">
          <PostSkeleton />
          <PostSkeleton />
          <PostSkeleton />
        </div>
      )}

      {/* Error State */}
      {error && !loading && (
        <div className="app-card flex flex-col items-center gap-3 rounded-2xl px-5 py-8 text-center sm:py-10" role="alert">
          <span className="grid h-11 w-11 place-items-center rounded-full border border-[var(--color-error)]/25 bg-[rgba(223,130,123,0.08)] text-[var(--color-error)]">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-serif text-lg font-semibold text-[var(--color-text-primary)]">The feed could not sync</h2>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)]">{error}</p>
          </div>
          <button
            type="button"
            onClick={refresh}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--color-border)] px-4 text-sm font-medium text-[var(--color-text-primary)] transition-colors hover:border-[var(--color-accent-primary)]/50 hover:bg-[var(--color-background-secondary)]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Try again
          </button>
        </div>
      )}

      {/* Feed Posts */}
      {!loading && posts.map((post) => (
        <PostCard key={post.id} post={post} />
      ))}

      {/* Load More Trigger / Loading More State */}
      {hasMore && !error && (
        <div ref={ref} className="flex flex-col items-center gap-4 py-8" aria-live="polite">
          {loadingMore ? (
            <div className="w-full space-y-6">
              <PostSkeleton />
            </div>
          ) : (
            <div className="h-20 w-full" /> // Target for observer
          )}
        </div>
      )}

      {/* Empty Feed */}
      {!loading && posts.length === 0 && !error && (
        <div className="app-card flex flex-col items-center rounded-2xl px-6 py-16 text-center sm:py-20">
          <span className="mb-5 grid h-14 w-14 place-items-center rounded-full border border-[var(--color-accent-primary)]/25 bg-[rgba(214,183,122,0.08)] text-[var(--color-accent-primary)]">
            <Sparkles className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2 className="font-serif text-xl font-semibold text-[var(--color-text-primary)]">Your feed is ready for a first post</h2>
          <p className="mt-2 max-w-sm text-sm leading-6 text-[var(--color-text-secondary)]">
            New moments from the community will appear here.
          </p>
        </div>
      )}

      {/* End of feed message */}
      {!hasMore && posts.length > 0 && !loading && (
        <div className="flex flex-col items-center gap-2 py-10 text-center">
          <div className="mb-3 h-px w-16 bg-[var(--color-border)]" />
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--color-text-muted)]">
            End of Transmission 🛑
          </p>
        </div>
      )}
    </div>
  );
}
