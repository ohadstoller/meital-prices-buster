"use client";

import { motion } from "motion/react";
import { Display, EvidenceBubble, Kicker } from "@/components/fin";

interface Props {
  /** ₪ amount on the current receipt (e.g. 53.6). */
  frayerTax: number;
  /** Top 5 products by ₪ overcharge on the current receipt. */
  topOutliers: Array<{ id: string; name: string; diff: number }>;
}

/**
 * Final-summary block focused on the current receipt: total unnecessary spend
 * and the products that drove it.
 */
export function FrayerSummaryBlock({
  frayerTax,
  topOutliers,
}: Props) {
  const top = topOutliers.slice(0, 5);
  const maxDiff = Math.max(...top.map((o) => o.diff), 1);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="flex w-full flex-col gap-2"
    >
      <div className="self-start" dir="rtl">
        <div
          className="bg-ink px-3.5 py-2.5 text-cream"
          style={{ borderRadius: 18, borderTopRightRadius: 4 }}
        >
          <Kicker size={9} color="rgba(251,248,241,0.6)" className="!text-cream/60">
            בקבלה הזו לבד
          </Kicker>
          <div className="mt-1">
            <Display size={22} color="var(--color-cream)">
              +₪{frayerTax.toFixed(2)}
            </Display>
          </div>
        </div>
      </div>

      <EvidenceBubble animate={false} flush className="!max-w-[96%] overflow-hidden">
        <div
          className="flex items-center justify-between bg-ink px-3 py-1.5 font-mono text-[10px] font-semibold uppercase text-cream"
          style={{ letterSpacing: "0.1em", borderTopLeftRadius: 14 }}
        >
          <span>איפה שילמת יותר</span>
          <span className="text-mustard">בקבלה הזו</span>
        </div>
        <ul>
          {top.map((p, i) => {
            const barW = (p.diff / maxDiff) * 100;
            return (
              <li
                key={p.id}
                className={`relative ${i > 0 ? "border-t border-ink-15" : ""}`}
                style={{ padding: "9px 12px" }}
              >
                <span
                  aria-hidden
                  className="absolute right-0 top-0 bottom-0 bg-mustard-soft"
                  style={{ width: `${barW}%` }}
                />
                <div className="relative flex items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-2">
                    <span
                      className="font-mono text-[10px] font-semibold text-ink-50"
                      style={{ letterSpacing: "0.05em" }}
                    >
                      0{i + 1}
                    </span>
                    <span className="text-[13px] font-semibold text-ink">
                      {p.name}
                    </span>
                  </div>
                  <Display size={13}>+₪{p.diff.toFixed(2)}</Display>
                </div>
              </li>
            );
          })}
        </ul>
      </EvidenceBubble>
    </motion.div>
  );
}
