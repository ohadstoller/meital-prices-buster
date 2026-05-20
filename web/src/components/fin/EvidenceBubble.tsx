"use client";

import { CSSProperties, ReactNode, forwardRef } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

interface Props {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  /** Disable entrance animation (when handled externally). */
  animate?: boolean;
  /** Skip internal padding (for cards that draw their own header strip). */
  flush?: boolean;
}

/**
 * Cream-on-cream bubble with a 2px ink border — holds receipts and
 * structured "evidence" cards. Top-right corner is square to mirror MBubble.
 */
export const EvidenceBubble = forwardRef<HTMLDivElement, Props>(function EvidenceBubble(
  { children, className, style, animate = true, flush = false },
  ref
) {
  const content = (
    <div
      ref={ref}
      dir="rtl"
      className={cn(
        "relative max-w-[92%] self-start text-[14px] font-medium leading-relaxed text-ink",
        "border-2 border-ink bg-cream",
        flush ? "p-0" : "px-3.5 py-3",
        className
      )}
      style={{
        borderRadius: 18,
        borderTopRightRadius: 4,
        ...style,
      }}
    >
      {children}
    </div>
  );

  if (!animate) return content;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.28, ease: "easeOut" }}
      className="flex w-full justify-start"
    >
      {content}
    </motion.div>
  );
});
