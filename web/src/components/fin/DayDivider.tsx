import { ReactNode } from "react";

interface Props {
  children?: ReactNode;
}

/** Subtle date label between chat segments. */
export function DayDivider({ children = "היום" }: Props) {
  return (
    <div
      className="my-1 text-center font-mono text-[10px] font-semibold uppercase text-ink-50"
      style={{ letterSpacing: "0.1em" }}
    >
      {children}
    </div>
  );
}
