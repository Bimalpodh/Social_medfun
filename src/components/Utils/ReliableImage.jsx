import { useRef, useState } from "react";

export default function ReliableImage({
  src,
  fallbackSrc,
  fallbackKind = "media",
  alt = "",
  className = "",
  ...imageProps
}) {
  const [failure, setFailure] = useState(null);
  const failureStageRef = useRef(null);
  const sourceKey = typeof src === "string" && src.trim() ? src : "__missing__";
  const state = failure?.source === sourceKey ? failure.state : "primary";
  const useFallback = sourceKey === "__missing__" || state === "fallback";
  const imageSrc = useFallback ? fallbackSrc : src;

  if (!imageSrc || state === "unavailable") {
    return (
      <span
        className={`${className} grid place-items-center bg-[var(--color-background-secondary)] text-[var(--color-text-muted)]`}
        role="img"
        aria-label={alt ? `${alt} unavailable` : "Image unavailable"}
      >
        {fallbackKind === "avatar" ? (
          <svg viewBox="0 0 24 24" className="h-1/2 w-1/2 max-h-10 max-w-10" aria-hidden="true">
            <circle cx="12" cy="8" r="4" fill="currentColor" />
            <path d="M4 21a8 8 0 0 1 16 0" fill="currentColor" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-1/2 w-1/2 max-h-12 max-w-12" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <circle cx="8.5" cy="9" r="1.5" />
            <path d="m21 15-5-5L5 20" />
          </svg>
        )}
      </span>
    );
  }

  return (
    <img
      {...imageProps}
      src={imageSrc}
      alt={alt}
      className={className}
      onError={() => {
        const currentStage = failureStageRef.current?.source === sourceKey
          ? failureStageRef.current.stage
          : "primary";
        if (currentStage === "unavailable") return;

        if (currentStage === "fallback" || !fallbackSrc || fallbackSrc === src) {
          failureStageRef.current = { source: sourceKey, stage: "unavailable" };
          setFailure({ source: sourceKey, state: "unavailable" });
        } else {
          failureStageRef.current = { source: sourceKey, stage: "fallback" };
          setFailure({ source: sourceKey, state: "fallback" });
        }
      }}
    />
  );
}
