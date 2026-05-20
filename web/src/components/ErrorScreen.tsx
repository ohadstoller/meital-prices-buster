"use client";

import { motion } from "motion/react";
import { ChatHeader } from "./ChatHeader";
import {
  EvidenceBubble,
  GhostButton,
  Kicker,
  PrimaryButton,
} from "@/components/fin";
import type { ErrorCode } from "@/types/api";

interface Props {
  icon: string;
  iconColor?: string;
  title: string;
  body: string;
  hint?: string;
  primaryCta?: { label: string; onClick: () => void };
  secondaryCta?: { label: string; onClick: () => void };
  errorCode?: ErrorCode;
}

/**
 * Universal error template — see docs/final-screens/final-screens-4-errors.jsx
 * `FinErrorScreen`. All 8 codes funnel through this component.
 */
export function ErrorScreen({
  icon,
  iconColor,
  title,
  body,
  hint,
  primaryCta,
  secondaryCta,
  errorCode,
}: Props) {
  const ring = iconColor ?? "var(--color-red)";

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-cream">
      <ChatHeader subtitle="משהו לא הסתדר" compact />

      <main
        dir="rtl"
        className="flex flex-1 flex-col items-center gap-3.5 px-5 py-6"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: "spring", stiffness: 320, damping: 22 }}
          className="mt-4 flex items-center justify-center rounded-full bg-cream font-latin"
          style={{
            width: 72,
            height: 72,
            border: `2.5px solid ${ring}`,
            fontSize: 32,
            fontWeight: 800,
            color: ring,
          }}
          aria-hidden
        >
          {icon}
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: "easeOut", delay: 0.08 }}
          className="text-center"
        >
          <h1
            className="font-display text-[22px] font-extrabold leading-tight text-ink"
            style={{ letterSpacing: "-0.5px" }}
          >
            {title}
          </h1>
          <p className="mx-auto mt-2.5 max-w-[260px] text-[13px] font-medium leading-relaxed text-ink-70">
            {body}
          </p>
        </motion.div>

        {hint && (
          <EvidenceBubble className="!max-w-full px-3 py-2.5" animate>
            <div className="flex items-start gap-2">
              <span className="text-[14px] leading-tight" aria-hidden>
                💡
              </span>
              <p className="text-[11px] font-medium leading-relaxed text-ink">
                {hint}
              </p>
            </div>
          </EvidenceBubble>
        )}

        <div className="flex-1" />

        <div className="flex w-full flex-col gap-2">
          {primaryCta && (
            <PrimaryButton arrow onClick={primaryCta.onClick}>
              {primaryCta.label}
            </PrimaryButton>
          )}
          {secondaryCta && (
            <GhostButton onClick={secondaryCta.onClick}>
              {secondaryCta.label}
            </GhostButton>
          )}
        </div>

        {errorCode && (
          <Kicker color="var(--color-ink-50)" size={9}>
            ERR · {errorCode}
          </Kicker>
        )}
      </main>
    </div>
  );
}
