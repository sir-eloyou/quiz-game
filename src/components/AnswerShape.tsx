import type { AnswerStyle } from "@/lib/answer";

export function AnswerShape({
  shape,
  className = "h-5 w-5",
}: {
  shape: AnswerStyle["shape"];
  className?: string;
}) {
  if (shape === "triangle") {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor">
        <path d="M12 3.5 21.5 20h-19L12 3.5Z" />
      </svg>
    );
  }
  if (shape === "diamond") {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor">
        <path d="M12 2.5 21.5 12 12 21.5 2.5 12 12 2.5Z" />
      </svg>
    );
  }
  if (shape === "circle") {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor">
        <circle cx="12" cy="12" r="9.5" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="currentColor">
      <rect x="3" y="3" width="18" height="18" rx="2.5" />
    </svg>
  );
}
