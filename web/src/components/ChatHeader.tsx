import { ReactNode } from "react";
import { MeitalAvatar } from "./MeitalAvatar";

interface Props {
  subtitle?: string;
  onClose?: () => void;
  compact?: boolean;
  right?: ReactNode;
}

/**
 * Chat-style header: avatar, name "מיטל", live green dot + status subtitle,
 * optional close ×. Used on chat / summary / share / OCR screens.
 */
export function ChatHeader({
  subtitle = "פעילה עכשיו",
  onClose,
  compact = false,
  right,
}: Props) {
  return (
    <header
      dir="rtl"
      className="flex shrink-0 items-center gap-2.5 border-b border-ink-08 bg-cream"
      style={{
        padding: compact ? "8px 16px" : "10px 18px",
      }}
    >
      <MeitalAvatar size={compact ? 28 : 32} />
      <div className="flex-1 min-w-0">
        <div
          className="font-display font-bold text-ink"
          style={{ fontSize: compact ? 13 : 14 }}
        >
          מיטל
        </div>
        <div className="mt-px flex items-center gap-1.5">
          <span className="block h-1.5 w-1.5 rounded-full bg-green" aria-hidden />
          <span className="text-[10px] font-medium text-ink-70">{subtitle}</span>
        </div>
      </div>
      {right}
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="סגירה"
          className="text-lg font-normal text-ink-50 transition hover:text-ink"
        >
          ×
        </button>
      )}
    </header>
  );
}
