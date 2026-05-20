"use client";

import { CSSProperties, ReactNode } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

interface Props {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
  animate?: boolean;
}

/**
 * User reply bubble — recessed cream-deep, top-left squared (RTL: visually
 * the upper-end corner is square), right-aligned.
 */
export function UBubble({ children, className, style, animate = true }: Props) {
  const inner = (
    <div
      dir="rtl"
      className={cn(
        "max-w-[75%] self-end text-[14px] font-medium leading-relaxed text-ink",
        "bg-cream-deep px-3.5 py-2.5",
        className
      )}
      style={{
        borderRadius: 18,
        borderTopLeftRadius: 4,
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
      className="flex w-full justify-end"
    >
      {inner}
    </motion.div>
  );
}
