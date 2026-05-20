"use client";

import { ReactNode, MouseEventHandler } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

interface Props {
  children: ReactNode;
  /** Render the inline mustard ← arrow (point-in-RTL). */
  arrow?: boolean;
  /** Reduce vertical padding (used inside footer rows). */
  compact?: boolean;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  disabled?: boolean;
  className?: string;
  type?: "button" | "submit" | "reset";
  "aria-label"?: string;
}

/**
 * Dark pill button — Meital's primary CTA. Mustard ← arrow optional.
 * Tap feedback via motion.button whileTap.
 */
export function PrimaryButton({
  children,
  arrow = false,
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
      whileHover={{ y: -1 }}
      transition={{ type: "spring", stiffness: 400, damping: 22 }}
      className={cn(
        "relative w-full rounded-full bg-ink text-center text-[14px] font-bold text-cream",
        "transition-colors hover:bg-ink-85 disabled:opacity-50",
        compact ? "px-4 py-3" : "px-5 py-3.5",
        className
      )}
    >
      {arrow && (
        <span
          aria-hidden
          className="absolute top-1/2 -translate-y-1/2 font-extrabold text-mustard"
          style={{
            left: 18,
            fontFamily: "var(--font-latin)",
            fontSize: 14,
          }}
        >
          ←
        </span>
      )}
      <span>{children}</span>
    </motion.button>
  );
}
