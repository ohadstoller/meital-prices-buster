"use client";

import { ReactNode } from "react";
import { GhostButton } from "./GhostButton";
import { PrimaryButton } from "./PrimaryButton";

interface Props {
  ghost: ReactNode;
  primary: ReactNode;
  onGhost?: () => void;
  onPrimary?: () => void;
  ghostFlex?: number;
  primaryFlex?: number;
  disabled?: boolean;
}

/**
 * Two-button footer row — ghost (left/start) + primary with mustard arrow.
 * Pinned at the bottom of any FinPhone screen.
 */
export function FooterButtons({
  ghost,
  primary,
  onGhost,
  onPrimary,
  ghostFlex = 1,
  primaryFlex = 1.4,
  disabled,
}: Props) {
  return (
    <div
      dir="rtl"
      className="flex shrink-0 items-stretch gap-2 border-t border-ink-08 bg-cream px-3.5 pt-2.5 pb-3.5"
    >
      <div style={{ flex: ghostFlex }}>
        <GhostButton onClick={onGhost} compact disabled={disabled}>
          {ghost}
        </GhostButton>
      </div>
      <div style={{ flex: primaryFlex }}>
        <PrimaryButton arrow compact onClick={onPrimary} disabled={disabled}>
          {primary}
        </PrimaryButton>
      </div>
    </div>
  );
}
