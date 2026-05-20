"use client";

import { motion } from "motion/react";

/**
 * Route-level template: re-mounts on every navigation, giving us a clean
 * opportunity to fade pages in. Lighter than wiring `usePathname` into a
 * provider.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      className="flex min-h-0 flex-1 flex-col"
    >
      {children}
    </motion.div>
  );
}
