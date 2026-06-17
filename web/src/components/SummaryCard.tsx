"use client";

import {
  Display,
  EvidenceBubble,
  Kicker,
  MustardHighlight,
  Stamp,
  StruckPrice,
} from "@/components/fin";

interface Props {
  paidTotal: number;
  fairTotal: number;
  frayerTax: number;
  frayerTaxPct: number;
  itemCount: number;
  receiptLineCount?: number;
  unmatchedCount?: number;
  outlierCount: number;
}

/**
 * Headline evidence bubble used in the chat intro. Mirrors the
 * `FinChatIntro` frayer summary card from the final designs.
 */
export function SummaryCard({
  paidTotal,
  fairTotal,
  frayerTax,
  frayerTaxPct,
  itemCount,
  receiptLineCount,
  unmatchedCount = 0,
  outlierCount,
}: Props) {
  const inferredUnmatchedCount = Math.max((receiptLineCount ?? itemCount) - itemCount, 0);
  const displayedUnmatchedCount = Math.max(unmatchedCount, inferredUnmatchedCount);
  const hasUnmatchedRows = displayedUnmatchedCount > 0;

  return (
    <EvidenceBubble className="mt-0.5 px-4 py-3.5">
      <Kicker className="mb-2">
        מס הפראייר · {hasUnmatchedRows ? "שורות שהתאמתי" : "קבלה זו"}
      </Kicker>

      <div className="flex items-baseline justify-between">
        <span className="text-[13px] font-medium text-ink-70">
          {hasUnmatchedRows ? "שילמת בשורות שהתאמתי" : "שילמת בפועל"}
        </span>
        <StruckPrice size={17}>₪{paidTotal.toFixed(2)}</StruckPrice>
      </div>
      <div className="mt-1.5 flex items-baseline justify-between">
        <span className="text-[13px] font-medium text-ink-70">הזול ביותר</span>
        <Display size={17}>₪{fairTotal.toFixed(2)}</Display>
      </div>

      <div
        className="mt-3 flex items-baseline justify-between pt-2.5"
        style={{ borderTop: "1.5px solid var(--color-ink)" }}
      >
        <span className="font-display text-[13px] font-bold text-ink">הפסדת</span>
        <MustardHighlight>
          <Display size={28}>₪{frayerTax.toFixed(2)}</Display>
        </MustardHighlight>
      </div>

      <p className="mt-2 text-[11px] font-medium leading-relaxed text-ink-70">
        <span className="num">{frayerTaxPct.toFixed(1)}%</span> יותר ממה שצריך ·{" "}
        {itemCount} מוצרים · {outlierCount} חורגים בולטים
      </p>
      {hasUnmatchedRows && (
        <p className="mt-1 text-[11px] font-medium leading-relaxed text-ink-70">
          {displayedUnmatchedCount} שורות בלי התאמה בטוחה לא נכנסו לחישוב.
        </p>
      )}

      <div className="pointer-events-none absolute -left-2.5 -top-2.5">
        <Stamp rotate={-9} size={10}>
          שוד יום
        </Stamp>
      </div>
    </EvidenceBubble>
  );
}
