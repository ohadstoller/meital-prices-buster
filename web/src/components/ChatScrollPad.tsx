"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

interface Props {
  children: React.ReactNode;
  className?: string;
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
export function ChatScrollPad({ children, className }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const BOTTOM_THRESHOLD_PX = 80;
    const isAtBottom = () =>
      el.scrollHeight - el.scrollTop - el.clientHeight < BOTTOM_THRESHOLD_PX;

    let sticky = true;
    let suppressNextScroll = false;
    let suppressTimer: ReturnType<typeof setTimeout> | undefined;

    // Initial mount: hard-pin so the latest message is visible.
    el.scrollTop = el.scrollHeight;

    const onScroll = () => {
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
      });
    };

    const observer = new MutationObserver(pinIfSticky);
    observer.observe(el, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      observer.disconnect();
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("scrollend", onScrollEnd);
      el.removeEventListener("wheel", lift);
      el.removeEventListener("touchstart", lift);
      el.removeEventListener("pointerdown", lift);
      el.removeEventListener("keydown", onKey);
      cancelAnimationFrame(raf);
      if (suppressTimer) clearTimeout(suppressTimer);
    };
  }, []);

  return (
    <div
      ref={ref}
      dir="rtl"
      className={cn(
        "scroll-hide flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overflow-x-hidden bg-cream px-3.5 py-3",
        className
      )}
    >
      {children}
    </div>
  );
}
