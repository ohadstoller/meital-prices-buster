import { CSSProperties, ReactNode } from "react";

interface Props {
  children: ReactNode;
  opacity?: number;
  style?: CSSProperties;
}

/**
 * Slim mustard highlight — sits *under* a display number at 32% of its
 * height. Never a block fill. Renders as a relatively positioned span so it
 * works inline with Display.
 */
export function MustardHighlight({ children, opacity = 0.85, style }: Props) {
  return (
    <span className="relative inline-block" style={style}>
      <span
        aria-hidden
        className="absolute -inset-x-0.5 bottom-px bg-mustard"
        style={{ height: "32%", opacity }}
      />
      <span className="relative">{children}</span>
    </span>
  );
}
