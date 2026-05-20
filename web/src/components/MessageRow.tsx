import { ReactNode } from "react";
import { MBubble } from "@/components/fin/MBubble";
import { UBubble } from "@/components/fin/UBubble";

interface Props {
  from?: "meital" | "user";
  children: ReactNode;
  /** Mustard-soft variant (Meital "why?" notes only). */
  soft?: boolean;
  /** Forwarded to bubble — disables internal entrance animation. */
  animate?: boolean;
}

/**
 * Compatibility wrapper around MBubble / UBubble. Existing code consumes
 * MessageRow; this keeps callsites simple while delegating to the FIN
 * primitives.
 */
export function MessageRow({
  from = "meital",
  children,
  soft = false,
  animate = true,
}: Props) {
  if (from === "user") {
    return <UBubble animate={animate}>{children}</UBubble>;
  }
  return (
    <MBubble soft={soft} animate={animate}>
      {children}
    </MBubble>
  );
}
