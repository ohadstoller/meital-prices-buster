import { CSSProperties, ReactNode } from "react";

interface Props {
  children: ReactNode;
  color?: string;
  rotate?: number;
  size?: number;
  className?: string;
  style?: CSSProperties;
}

/**
 * Angled bold-outlined stamp. Overlap evidence bubbles at -8° to -10°.
 * ONE per screen — emphasis tool, not decoration.
 */
export function Stamp({
  children,
  color = "var(--color-red)",
  rotate = -8,
  size = 11,
  className,
  style,
}: Props) {
  return (
    <div
      className={className}
      style={{
        display: "inline-block",
        border: `2px solid ${color}`,
        color,
        padding: "3px 8px",
        fontFamily: "var(--font-display)",
        fontWeight: 800,
        fontSize: size,
        letterSpacing: "0.04em",
        background: "var(--color-cream)",
        transform: `rotate(${rotate}deg)`,
        ...style,
      }}
    >
      {children}
    </div>
  );
}
