"use client";

import { ReactNode } from "react";
import { PrimaryButton } from "./PrimaryButton";

interface Props {
  children: ReactNode;
  onClick?: () => void;
  arrow?: boolean;
  disabled?: boolean;
}

/** Single full-width primary button footer. */
export function SingleFooter({
  children,
  onClick,
  arrow = true,
  disabled,
}: Props) {
  return (
    <div
      dir="rtl"
      className="shrink-0 border-t border-ink-08 bg-cream px-3.5 pt-2.5 pb-3.5"
    >
      <PrimaryButton arrow={arrow} compact onClick={onClick} disabled={disabled}>
        {children}
      </PrimaryButton>
    </div>
  );
}
