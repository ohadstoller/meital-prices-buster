"use client";

import { FooterButtons } from "@/components/fin/FooterButtons";
import { SingleFooter } from "@/components/fin/SingleFooter";

interface Props {
  ctaText: string;
  onCta: () => void;
  secondaryText?: string;
  onSecondary?: () => void;
  disabled?: boolean;
  /** Mute the primary CTA — kept for compat; visually no-op in new design. */
  muted?: boolean;
}

/**
 * Chat-pane footer. Delegates to FooterButtons (two CTAs) or SingleFooter
 * (one CTA) so the visual treatment stays consistent across screens.
 */
export function ChatInputBar({
  ctaText,
  onCta,
  secondaryText,
  onSecondary,
  disabled,
}: Props) {
  if (secondaryText) {
    return (
      <FooterButtons
        ghost={secondaryText}
        primary={ctaText}
        onGhost={onSecondary}
        onPrimary={onCta}
        disabled={disabled}
      />
    );
  }
  return (
    <SingleFooter onClick={onCta} disabled={disabled}>
      {ctaText}
    </SingleFooter>
  );
}
