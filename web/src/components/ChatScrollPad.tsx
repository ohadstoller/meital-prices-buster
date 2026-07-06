"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface Props {
  children: React.ReactNode;
  className?: string;
  showScrollHint?: boolean;
}

interface ScrollHintState {
  active: boolean;
  heightPct: number;
  topPct: number;
  visible: boolean;
}

const HIDDEN_SCROLL_HINT: ScrollHintState = {
  active: false,
  heightPct: 100,
  topPct: 0,
  visible: false,
};

const MIN_THUMB_HEIGHT_PCT = 12;
const SCROLL_HINT_IDLE_MS = 900;
const SCROLL_HINT_OVERFLOW_THRESHOLD_PX = 2;

function roundPct(value: number) {
  return Math.round(value * 10) / 10;
}

/**
 * Scrolling chat surface with "stick-to-bottom" behavior.
 *
 * - On initial mount: hard-pin to the bottom so the latest message is in view.
 * - When new content arrives: smooth-scroll to the bottom *only if the user
 *   is already there* (within ~80px). If the user has scrolled up to re-read
 *   older messages, leave their scroll position untouched.
 * - When the user scrolls back to the bottom (manually), re-engage the pin so
 *   subsequent reveals follow the latest message again.
 *
 * Implementation notes:
 *   - User-initiated scrolls (wheel / touch / key / drag) update stickiness
 *     via the `scroll` event.
 *   - Our own programmatic smooth-scrolls are suppressed via a flag that
 *     clears on `scrollend` (with a setTimeout fallback for Safari).
 *   - Any user input event lifts the suppression immediately so we always
 *     react to a real gesture, even one that interrupts the smooth scroll.
 */
export function ChatScrollPad({
  children,
  className,
  showScrollHint = false,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const hintIdleTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined
  );
  const [scrollHint, setScrollHint] =
    useState<ScrollHintState>(HIDDEN_SCROLL_HINT);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const BOTTOM_THRESHOLD_PX = 80;
    const isAtBottom = () =>
      el.scrollHeight - el.scrollTop - el.clientHeight < BOTTOM_THRESHOLD_PX;

    let sticky = true;
    let suppressNextScroll = false;
    let suppressTimer: ReturnType<typeof setTimeout> | undefined;

    const markScrollHintIdleLater = () => {
      if (hintIdleTimerRef.current) clearTimeout(hintIdleTimerRef.current);
      hintIdleTimerRef.current = setTimeout(() => {
        setScrollHint((current) =>
          current.visible ? { ...current, active: false } : current
        );
      }, SCROLL_HINT_IDLE_MS);
    };

    const updateScrollHint = (active = false) => {
      if (!showScrollHint) return;

      const scrollRange = el.scrollHeight - el.clientHeight;
      if (
        el.clientHeight <= 0 ||
        scrollRange <= SCROLL_HINT_OVERFLOW_THRESHOLD_PX
      ) {
        setScrollHint(HIDDEN_SCROLL_HINT);
        return;
      }

      const heightPct = roundPct(
        Math.max(
          MIN_THUMB_HEIGHT_PCT,
          Math.min(100, (el.clientHeight / el.scrollHeight) * 100)
        )
      );
      const maxTopPct = Math.max(0, 100 - heightPct);
      const topPct = roundPct(
        Math.min(
          maxTopPct,
          Math.max(0, (el.scrollTop / scrollRange) * maxTopPct)
        )
      );

      setScrollHint((current) => ({
        active: active ? true : current.active,
        heightPct,
        topPct,
        visible: true,
      }));

      if (active) markScrollHintIdleLater();
    };

    // Initial mount: hard-pin so the latest message is visible.
    el.scrollTop = el.scrollHeight;
    updateScrollHint(false);

    const onScroll = () => {
      updateScrollHint(true);
      if (suppressNextScroll) return;
      sticky = isAtBottom();
    };
    el.addEventListener("scroll", onScroll, { passive: true });

    const onScrollEnd = () => {
      suppressNextScroll = false;
      if (suppressTimer) {
        clearTimeout(suppressTimer);
        suppressTimer = undefined;
      }
    };
    el.addEventListener("scrollend", onScrollEnd);

    // Any user gesture lifts suppression immediately — so if the user pages
    // up mid-smooth-scroll, we react to *their* intent, not ours.
    const lift = () => {
      suppressNextScroll = false;
    };
    el.addEventListener("wheel", lift, { passive: true });
    el.addEventListener("touchstart", lift, { passive: true });
    el.addEventListener("pointerdown", lift, { passive: true });
    const onKey = (e: KeyboardEvent) => {
      const navKeys = [
        "ArrowUp",
        "ArrowDown",
        "PageUp",
        "PageDown",
        "Home",
        "End",
        " ",
      ];
      if (navKeys.includes(e.key)) lift();
    };
    el.addEventListener("keydown", onKey);

    let raf = 0;
    const pinIfSticky = () => {
      updateScrollHint(true);
      if (!sticky) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        suppressNextScroll = true;
        if (suppressTimer) clearTimeout(suppressTimer);
        // Fallback if scrollend isn't supported (older Safari).
        suppressTimer = setTimeout(() => {
          suppressNextScroll = false;
        }, 900);
        el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
        updateScrollHint(true);
      });
    };

    const observer = new MutationObserver(pinIfSticky);
    observer.observe(el, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    const onResize = () => updateScrollHint(false);
    window.addEventListener("resize", onResize);

    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("scrollend", onScrollEnd);
      el.removeEventListener("wheel", lift);
      el.removeEventListener("touchstart", lift);
      el.removeEventListener("pointerdown", lift);
      el.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(raf);
      if (suppressTimer) clearTimeout(suppressTimer);
      if (hintIdleTimerRef.current) clearTimeout(hintIdleTimerRef.current);
    };
  }, [showScrollHint]);

  const scrollSurface = (
    <div
      ref={ref}
      data-testid={showScrollHint ? "chat-scroll-pad" : undefined}
      dir="rtl"
      className={cn(
        "scroll-hide flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overflow-x-hidden bg-cream px-3.5 py-3",
        className
      )}
    >
      {children}
    </div>
  );

  if (!showScrollHint) return scrollSurface;

  return (
    <div className="relative flex min-h-0 flex-1 overflow-hidden bg-cream">
      {scrollSurface}
      {scrollHint.visible && (
        <div
          aria-hidden="true"
          data-testid="chat-scroll-hint-track"
          className="pointer-events-none absolute bottom-3 right-1.5 top-3 z-20 w-[3px] rounded-full transition-opacity duration-300 ease-out"
          style={{ opacity: scrollHint.active ? 1 : 0 }}
        >
          <div
            data-testid="chat-scroll-hint-thumb"
            className="absolute right-0 w-full rounded-full transition-[top,height] duration-200 ease-out"
            style={{
              background:
                "color-mix(in srgb, var(--color-ink) 34%, var(--color-cream) 66%)",
              boxShadow:
                "0 0 0 1px rgba(251, 248, 241, 0.72), 0 2px 8px rgba(23, 22, 20, 0.12)",
              height: `${scrollHint.heightPct}%`,
              top: `${scrollHint.topPct}%`,
            }}
          />
        </div>
      )}
    </div>
  );
}
