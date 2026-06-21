"use client";

import {
  Display,
  EvidenceBubble,
  Kicker,
  MustardHighlight,
  StruckPrice,
} from "@/components/fin";
import {
  locatedNotCheaperSentence,
  trueUnmatchedSentence,
} from "@/lib/receipt-display";

interface Props {
  paidTotal: number;
  fairTotal: number;
  frayerTax: number;
  frayerTaxPct: number;
  itemCount: number;
  receiptLineCount?: number;
  unmatchedCount?: number;
  locatedNotCheaperCount?: number;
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
  locatedNotCheaperCount = 0,
  outlierCount,
}: Props) {
  const inferredUnmatchedCount = Math.max((receiptLineCount ?? itemCount) - itemCount, 0);
  const displayedUnmatchedCount = Math.max(unmatchedCount, inferredUnmatchedCount);
  const displayedLocatedNotCheaperCount = Math.min(
    Math.max(locatedNotCheaperCount, 0),
    displayedUnmatchedCount
  );
  const trueUnmatchedCount = Math.max(
    displayedUnmatchedCount - displayedLocatedNotCheaperCount,
    0
  );
  const hasUnmatchedRows = displayedUnmatchedCount > 0;
  const hasCheaperEvidence = itemCount > 0 && frayerTax > 0;

  if (!hasCheaperEvidence) {
    return (
      <EvidenceBubble className="mt-0.5 px-4 py-3.5">
        <Kicker className="mb-2">סיכום הקבלה · אין ראיה זולה בטוחה</Kicker>

        <div
          className="mt-3 flex items-baseline justify-between pt-2.5"
          style={{ borderTop: "1.5px solid var(--color-ink)" }}
        >
          <span className="font-display text-[13px] font-bold text-ink">
            לא מצאתי חיסכון בטוח
          </span>
          <MustardHighlight>
            <Display size={28}>₪0.00</Display>
          </MustardHighlight>
        </div>

        {displayedLocatedNotCheaperCount > 0 ? (
          <p className="mt-2 text-[11px] font-medium leading-relaxed text-ink-70">
            {locatedNotCheaperSentence(displayedLocatedNotCheaperCount)}
            {trueUnmatchedCount > 0 ? ` ${trueUnmatchedSentence(trueUnmatchedCount)}` : ""}
          </p>
        ) : (
          <p className="mt-2 text-[11px] font-medium leading-relaxed text-ink-70">
            {displayedUnmatchedCount} שורות נקראו, אבל אף שורה לא הוכיחה מחיר זול יותר.
          </p>
        )}
        <p className="mt-1 text-[11px] font-medium leading-relaxed text-ink-70">
          כשאין ראיה בטוחה, אני לא מציגה חיסכון.
        </p>
      </EvidenceBubble>
    );
  }

  return (
    <EvidenceBubble className="mt-0.5 px-4 py-3.5">
      <Kicker className="mb-2">
        סיכום הקבלה · {hasUnmatchedRows ? "ראיות זולות בלבד" : "קבלה זו"}
      </Kicker>

      <div className="flex items-baseline justify-between">
        <span className="text-[13px] font-medium text-ink-70">
          {hasUnmatchedRows ? "שילמת בשורות עם ראיה" : "שילמת בפועל"}
        </span>
        <StruckPrice size={17}>₪{paidTotal.toFixed(2)}</StruckPrice>
      </div>
      <div className="mt-1.5 flex items-baseline justify-between">
        <span className="text-[13px] font-medium text-ink-70">מחיר זול שמצאתי</span>
        <Display size={17}>₪{fairTotal.toFixed(2)}</Display>
      </div>

      <div
        className="mt-3 flex items-baseline justify-between pt-2.5"
        style={{ borderTop: "1.5px solid var(--color-ink)" }}
      >
        <span className="font-display text-[13px] font-bold text-ink">
          מצאתי חיסכון
        </span>
        <MustardHighlight>
          <Display size={28}>₪{frayerTax.toFixed(2)}</Display>
        </MustardHighlight>
      </div>

      <p className="mt-2 text-[11px] font-medium leading-relaxed text-ink-70">
        <span className="num">{frayerTaxPct.toFixed(1)}%</span> מעל הראיה הזולה שמצאתי ·{" "}
        {itemCount} ראיות זולות מתוך {receiptLineCount ?? itemCount} שורות שנקראו ·{" "}
        {outlierCount} חיסכונות בולטים
      </p>
      {hasUnmatchedRows && (
        <p className="mt-1 text-[11px] font-medium leading-relaxed text-ink-70">
          {displayedLocatedNotCheaperCount > 0
            ? `${locatedNotCheaperSentence(displayedLocatedNotCheaperCount)} ${trueUnmatchedSentence(trueUnmatchedCount)}`
            : `${displayedUnmatchedCount} שורות שלא נמצאה להן ראיה זולה בטוחה לא נכנסו לחישוב.`}
        </p>
      )}
    </EvidenceBubble>
  );
}
