import { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

interface Props {
  children: ReactNode;
  color?: string;
  className?: string;
  style?: CSSProperties;
  size?: number;
}

/**
 * Uppercase DM Mono label — section headers, breadcrumbs, "INSIGHT" tags.
 * The visual cousin of an editorial dek.
 */
export function Kicker({ children, color, className, style, size = 10 }: Props) {
  return (
    <div
      className={cn("font-mono font-semibold uppercase text-ink-70", className)}
      style={{
        fontSize: size,
        letterSpacing: "0.12em",
        color,
        ...style,
      }}
    >
      {children}
    </div>
  );
}
