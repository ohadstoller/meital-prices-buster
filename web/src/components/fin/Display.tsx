import { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

interface Props {
  children: ReactNode;
  size?: number;
  color?: string;
  className?: string;
  style?: CSSProperties;
  as?: "span" | "div" | "p";
}

/**
 * Display number — Heebo 800, tight tracking. The "loud" type style
 * reserved for verdict %s, yearly projections, and headline ₪ amounts.
 */
export function Display({
  children,
  size = 32,
  color,
  className,
  style,
  as = "span",
}: Props) {
  const Tag = as;
  return (
    <Tag
      className={cn("num font-extrabold leading-none", className)}
      style={{
        fontSize: size,
        letterSpacing: size > 30 ? "-1.2px" : "-0.5px",
        color,
        ...style,
      }}
    >
      {children}
    </Tag>
  );
}
