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
  /** Top-left stamp text. Use sparingly (one per screen). */
  stampText?: string | null;
  stampColor?: string;
  compact?: boolean;
  /** Optional cheapest-where summary, shown in the bottom row. */
  cheapest?: { chain: string; city?: string } | null;
  /** Optional concise evidence label for the match path. */
  matchEvidence?: string | null;
  /** Optional receipt quantity/unit context. */
  priceNote?: string | null;
  /** Optional total savings context for multi-unit receipt rows. */
  savingsNote?: string | null;
}

/**
 * Product evidence card used in the chat reveal — product number strip,
 * paid vs. fair prices, verdict percent, optional angled stamp.
 */
export function EvidenceProductCard({
  name,
  paid,
  fair,
  pct,
  showVerdict = true,
  evidenceNum,
  stampText,
  stampColor = "var(--color-red)",
  compact = false,
  cheapest,
  matchEvidence,
  priceNote,
  savingsNote,
}: Props) {
  const fairLocation = cheapest
    ? [cheapest.chain, cheapest.city].filter(Boolean).join(" ")
    : null;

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
        {evidenceNum != null && (
          <div
            className="bg-ink px-3 py-1.5 font-mono text-[10px] font-semibold uppercase text-cream"
            style={{ letterSpacing: "0.1em", borderTopLeftRadius: 14 }}
          >
            <span>
              מוצר {evidenceNum}
            </span>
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

          {matchEvidence && (
            <div
              data-testid="match-evidence-label"
              className="mt-1 text-[11px] font-semibold leading-snug text-ink-50"
            >
              {matchEvidence}
            </div>
          )}

          {showVerdict && (paid != null || fair != null) && (
            <div
              data-testid="verdict-price-pair"
              className="mt-3 grid grid-cols-2 gap-3 border-t border-ink-15 pt-2.5"
            >
              {paid != null && (
                <div>
                  <Kicker size={9} color="var(--color-ink-50)">
                    שילמת
                  </Kicker>
                  <div className="mt-1">
                    <Display size={28} color="var(--color-ink)">
                      ₪{paid}
                    </Display>
                  </div>
                </div>
              )}
              {fair != null && (
                <div>
                  <Kicker size={9} color="var(--color-ink-50)">
                    מחיר זול שמצאתי
                  </Kicker>
                  <div className="mt-1">
                    <Display size={28} color="var(--color-ink)">
                      ₪{fair}
                    </Display>
                  </div>
                  {fairLocation && (
                    <div className="mt-1 text-[11px] font-semibold leading-snug text-ink">
                      {fairLocation}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {showVerdict && pct != null && (
            <div className="mt-2 flex items-baseline gap-1.5 text-red">
              <Display size={18} color="var(--color-red)">
                +{pct}%
              </Display>
              <div className="text-[11px] font-semibold leading-snug">
                מעל המחיר הזול שמצאתי
              </div>
            </div>
          )}

          {showVerdict && (priceNote || savingsNote) && (
            <div className="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-[11px] font-semibold leading-snug text-ink-70">
              {priceNote && <span>{priceNote}</span>}
              {savingsNote && <span>{savingsNote}</span>}
            </div>
          )}

          {!showVerdict && (paid != null || fair != null) && (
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
                <div className="text-start">
                  <Kicker size={9} color="var(--color-ink-50)">
                    מחיר זול שמצאתי
                  </Kicker>
                  <div className="mt-0.5">
                    <Display size={17}>₪{fair}</Display>
                  </div>
                  {fairLocation && (
                    <div className="mt-1 text-[11px] font-semibold leading-snug text-ink">
                      {fairLocation}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {!showVerdict && (priceNote || savingsNote) && (
            <div className="mt-2 flex flex-wrap gap-x-2 gap-y-1 text-[11px] font-semibold leading-snug text-ink-70">
              {priceNote && <span>{priceNote}</span>}
              {savingsNote && <span>{savingsNote}</span>}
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
