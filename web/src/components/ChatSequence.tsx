"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import { TypingIndicator } from "./TypingIndicator";

export interface SequenceItem {
  /** Stable React key for this item. */
  key: string;
  /** What to render once revealed. */
  node: React.ReactNode;
  /**
   * Milliseconds to show the typing indicator before revealing this item.
   * Set to 0 for items that should appear silently (e.g. a footer note).
   */
  typingMs?: number;
  /**
   * Extra dwell time *after* this item is revealed (before the next typing
   * starts). Use it on dramatic beats so the reader has space to absorb a
   * heavy reveal (evidence cards, the yearly projection, the closing ask).
   */
  holdMs?: number;
}

interface Props {
  items: SequenceItem[];
  onComplete?: () => void;
  /** Pause between revealing one item and starting the next typing indicator. */
  gapMs?: number;
}

const DEFAULT_TYPING_MS = 1500;
const DEFAULT_GAP_MS = 800;

/**
 * Reveals chat items one at a time with a typing indicator between each.
 *
 * Pacing model:
 *   typing(typingMs)  ->  reveal item  ->  hold(gapMs + item.holdMs)  ->  next
 *
 * The defaults are tuned to feel like a real person composing — fast enough
 * to keep momentum, slow enough that the reader can land on each reveal.
 *
 * When `items` changes (different reference), the sequence restarts from the
 * beginning — so callers should memoize the array. `onComplete` is called once
 * the last item has been revealed.
 */
export function ChatSequence({ items, onComplete, gapMs = DEFAULT_GAP_MS }: Props) {
  const [shownCount, setShownCount] = useState(0);
  const [typing, setTyping] = useState(false);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  });

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Restart from scratch whenever the items reference changes — valid
    // reset-on-prop-change pattern.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShownCount(0);
    setTyping(false);

    function step(i: number) {
      if (cancelled) return;
      if (i >= items.length) {
        onCompleteRef.current?.();
        return;
      }
      const item = items[i];
      const typingMs = item.typingMs ?? DEFAULT_TYPING_MS;
      const dwell = gapMs + (item.holdMs ?? 0);

      if (typingMs <= 0) {
        // Silent reveal — no typing indicator.
        setShownCount(i + 1);
        timer = setTimeout(() => step(i + 1), dwell);
        return;
      }
      setTyping(true);
      timer = setTimeout(() => {
        if (cancelled) return;
        setTyping(false);
        setShownCount(i + 1);
        timer = setTimeout(() => step(i + 1), dwell);
      }, typingMs);
    }

    step(0);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [items, gapMs]);

  return (
    <>
      {items.slice(0, shownCount).map((item) => (
        <Fragment key={item.key}>{item.node}</Fragment>
      ))}
      <AnimatePresence mode="popLayout">
        {typing && <TypingIndicator />}
      </AnimatePresence>
    </>
  );
}
