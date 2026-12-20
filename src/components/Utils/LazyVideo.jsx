import { useEffect, useRef, useState } from "react";

export default function LazyVideo({
  src,
  className,
  preload = "metadata",
  poster,
  ...videoProps
}) {
  const videoRef = useRef(null);
  const [loadedSrc, setLoadedSrc] = useState(null);
  const [failedSrc, setFailedSrc] = useState(null);
  const hasValidSrc = typeof src === "string" && src.trim().length > 0;
  const supportsIntersectionObserver =
    typeof window !== "undefined" && "IntersectionObserver" in window;

  useEffect(() => {
    if (!hasValidSrc || loadedSrc === src || !supportsIntersectionObserver) {
      return undefined;
    }

    const video = videoRef.current;
    if (!video) return undefined;

    let active = true;
    const observer = new IntersectionObserver(([entry]) => {
      if (active && entry?.isIntersecting) {
        setLoadedSrc(src);
        observer.disconnect();
      }
    }, { rootMargin: "320px 0px" });

    observer.observe(video);
    return () => {
      active = false;
      observer.disconnect();
    };
  }, [hasValidSrc, loadedSrc, src, supportsIntersectionObserver]);

  if (!hasValidSrc || failedSrc === src) {
    return (
      <div
        className={`${className || ""} bg-slate-900/70`}
        role="img"
        aria-label="Video preview unavailable"
      />
    );
  }

  const isNearViewport = loadedSrc === src || !supportsIntersectionObserver;

  return (
    <video
      {...videoProps}
      ref={videoRef}
      src={isNearViewport ? src : undefined}
      poster={poster}
      preload={isNearViewport ? preload : "none"}
      onError={() => setFailedSrc(src)}
      className={className}
    />
  );
}
