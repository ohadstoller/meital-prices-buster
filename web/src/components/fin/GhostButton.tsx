"use client";

import { ReactNode, MouseEventHandler } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

interface Props {
  children: ReactNode;
  compact?: boolean;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  disabled?: boolean;
  className?: string;
  type?: "button" | "submit" | "reset";
  "aria-label"?: string;
}

/** Outlined transparent pill — secondary CTA. */
export function GhostButton({
  children,
  compact = false,
  className,
  onClick,
  disabled,
  type = "button",
  "aria-label": ariaLabel,
}: Props) {
  return (
    <motion.button
      type={type}
      dir="rtl"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      whileTap={{ scale: 0.97 }}
      transition={{ type: "spring", stiffness: 400, damping: 22 }}
      className={cn(
        "w-full rounded-full border-[1.5px] border-ink bg-transparent text-center text-[13px] font-medium text-ink",
        "transition-colors hover:bg-ink-08 disabled:opacity-50",
        compact ? "px-4 py-2.5" : "px-4 py-3",
        className
      )}
    >
      {children}
    </motion.button>
  );
}
