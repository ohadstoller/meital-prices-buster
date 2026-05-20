"use client";

import { Kicker, MBubble } from "@/components/fin";

interface Props {
  category: string;
  text: string;
}

/**
 * Editorial "why?" note — appears after a heavy evidence card. Rendered as
 * a mustard-soft MBubble so it visually parents Meital's voice.
 */
export function InsightCard({ category, text }: Props) {
  return (
    <MBubble soft className="!max-w-[90%]">
      <Kicker className="mb-1">למה זה ככה? · {category}</Kicker>
      <p className="text-[13px] font-medium leading-relaxed text-ink">{text}</p>
    </MBubble>
  );
}
