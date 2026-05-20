"use client";

import { motion } from "motion/react";

/**
 * Three-dot typing indicator styled as a Meital bubble (dark, top-right-square).
 * Mounted briefly between revealed messages by ChatSequence.
 */
export function TypingIndicator() {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.08 } }}
      transition={{ duration: 0.16, ease: "easeOut" }}
      dir="rtl"
      className="flex w-full justify-start"
      aria-label="מיטל מקלידה"
      aria-live="polite"
    >
      <div
        className="bg-ink"
        style={{
          padding: "10px 14px",
          borderRadius: 18,
          borderTopRightRadius: 4,
        }}
      >
        <div className="flex items-center gap-1">
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              animate={{ y: [0, -3, 0], opacity: [0.4, 1, 0.4] }}
              transition={{
                duration: 0.95,
                repeat: Infinity,
                delay: i * 0.15,
                ease: "easeInOut",
              }}
              className="block h-1.5 w-1.5 rounded-full bg-cream"
            />
          ))}
        </div>
      </div>
    </motion.div>
  );
}
