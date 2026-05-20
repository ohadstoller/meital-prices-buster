import { ReactNode } from "react";

interface Props {
  children: ReactNode;
  size?: number;
  weight?: number;
  color?: string;
  lineColor?: string;
}

/**
 * Number with a red diagonal strikethrough. Use for prices the user paid
 * that are higher than the fair price.
 */
export function StruckPrice({
  children,
  size = 18,
  weight = 800,
  color = "var(--color-ink)",
  lineColor = "var(--color-red)",
}: Props) {
  return (
    <span className="relative inline-block num">
      <span
        style={{
          fontSize: size,
          fontWeight: weight,
          letterSpacing: "-0.3px",
          color,
        }}
      >
        {children}
      </span>
      <span
        aria-hidden
        className="absolute pointer-events-none"
        style={{
          top: "52%",
          left: -3,
          right: -3,
          height: 2.5,
          background: lineColor,
          transform: "rotate(-5deg)",
        }}
      />
    </span>
  );
}
