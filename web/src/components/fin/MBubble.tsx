"use client";

import { CSSProperties, ReactNode } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

interface Props {
  children: ReactNode;
  /** Mustard-soft variant for "why?" / insight notes. */
  soft?: boolean;
  className?: string;
  style?: CSSProperties;
  /** Disable entrance animation (useful when wrapped by ChatSequence). */
  animate?: boolean;
}

/**
 * Meital's bubble — dark, top-right squared, RTL. The agent's voice.
 * Never put structured data inside; that's what EvidenceBubble is for.
 */
export function MBubble({
  children,
  soft = false,
  className,
  style,
  animate = true,
}: Props) {
  const inner = (
    <div
      dir="rtl"
      className={cn(
        "max-w-[85%] self-start text-[14px] font-medium leading-relaxed",
        "px-3.5 py-2.5",
        soft ? "bg-mustard-soft text-ink" : "bg-ink text-cream",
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

  if (!animate) return inner;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="flex w-full justify-start"
    >
      {inner}
    </motion.div>
  );
}
