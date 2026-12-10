import { cn } from "@/lib/utils";

/** Dueprint 로고 (파란 D + 문서 줄 두 개). 원본 이미지를 같은 비율의 벡터로 옮긴 것. */
export const LOGO_COLOR = "#5E6DE2";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 283 275" className={cn("h-6 w-auto", className)} fill={LOGO_COLOR} aria-hidden>
      <path
        fillRule="evenodd"
        d="M8 0H145.5A137.5 137.5 0 0 1 145.5 275H8A8 8 0 0 1 0 267V8A8 8 0 0 1 8 0ZM64 74H142A65 65 0 0 1 142 204H64Z"
      />
      <rect x="84" y="113" width="86" height="18" rx="9" />
      <rect x="84" y="149" width="86" height="18" rx="9" />
    </svg>
  );
}
