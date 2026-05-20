"use client";

import { motion } from "motion/react";
import { Display } from "./Display";
import { Kicker } from "./Kicker";
import { Stamp } from "./Stamp";
import { StruckPrice } from "./StruckPrice";

interface Props {
  name: string;
  /** What the user paid (ILS). */
  paid?: string | number;
  /** Fair / cheapest price (ILS). */
  fair?: string | number;
  /** Overcharge percent — drives the verdict callout. */
  pct?: number;
  showVerdict?: boolean;
  evidenceNum?: number | string | null;
  /** Total overcharge in shekels — header strip suffix (e.g. "9.20"). */
  overcharge?: string | number | null;
  /** Top-left stamp text. Use sparingly (one per screen). */
  stampText?: string | null;
  stampColor?: string;
  compact?: boolean;
  /** Optional cheapest-where summary, shown in the bottom row. */
  cheapest?: { chain: string; city?: string } | null;
}

/**
 * Heavy evidence card used in the chat reveal — header strip with ראיה NN
 * and +₪x.xx, big verdict %, paid vs. fair, optional angled stamp.
 */
export function EvidenceProductCard({
  name,
  paid,
  fair,
  pct,
  showVerdict = true,
  evidenceNum,
  overcharge,
  stampText,
  stampColor = "var(--color-red)",
  compact = false,
  cheapest,
}: Props) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.28, ease: "easeOut" }}
      className="relative w-full max-w-[92%] self-start"
    >
      <div
        dir="rtl"
        className="relative overflow-visible border-2 border-ink bg-cream"
        style={{ borderRadius: 18, borderTopRightRadius: 4 }}
      >
        {(evidenceNum != null || overcharge != null) && (
          <div
            className="flex items-center justify-between bg-ink px-3 py-1.5 font-mono text-[10px] font-semibold uppercase text-cream"
            style={{ letterSpacing: "0.1em", borderTopLeftRadius: 14 }}
          >
            <span>
              {evidenceNum != null
                ? `ראיה ${String(evidenceNum).padStart(2, "0")}`
                : ""}
            </span>
            {overcharge != null && (
              <span className="num text-mustard">+₪{overcharge}</span>
            )}
          </div>
        )}

        <div className={compact ? "px-3 pt-2.5 pb-3" : "px-3.5 pt-3.5 pb-4"}>
          <div
            className="font-display font-bold text-ink leading-tight"
            style={{
              fontSize: compact ? 14 : 16,
              letterSpacing: "-0.2px",
            }}
          >
            {name}
          </div>

          {showVerdict && pct != null && (
            <div className="mt-2.5 flex items-baseline gap-2">
              <Display size={36} color="var(--color-red)">
                +{pct}%
              </Display>
              <div className="text-[11px] font-medium leading-snug text-ink-70">
                מעל המחיר
                <br />
                ההוגן
              </div>
            </div>
          )}

          {(paid != null || fair != null) && (
            <div
              className="mt-3 flex items-start justify-between border-t border-ink-15 pt-2.5"
            >
              {paid != null && (
                <div>
                  <Kicker size={9} color="var(--color-ink-50)">
                    שילמת
                  </Kicker>
                  <div className="mt-0.5">
                    <StruckPrice size={17}>₪{paid}</StruckPrice>
                  </div>
                </div>
              )}
              {fair != null && (
                <div>
                  <Kicker size={9} color="var(--color-ink-50)">
                    הוגן
                  </Kicker>
                  <div className="mt-0.5">
                    <Display size={17}>₪{fair}</Display>
                  </div>
                </div>
              )}
              {cheapest && (
                <div className="text-start">
                  <Kicker size={9} color="var(--color-ink-50)">
                    הזול ביותר
                  </Kicker>
                  <div className="mt-1 text-[11px] font-semibold leading-snug text-ink">
                    {cheapest.chain}
                    {cheapest.city && (
                      <>
                        <br />
                        {cheapest.city}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {stampText && (
        <div className="pointer-events-none absolute -left-2 top-5">
          <Stamp color={stampColor} rotate={-9} size={10}>
            {stampText}
          </Stamp>
        </div>
      )}
    </motion.div>
  );
}
