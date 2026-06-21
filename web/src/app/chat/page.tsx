"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ChatHeader } from "@/components/ChatHeader";
import { ChatScrollPad } from "@/components/ChatScrollPad";
import { ChatInputBar } from "@/components/ChatInputBar";
import { MessageRow } from "@/components/MessageRow";
import { SummaryCard } from "@/components/SummaryCard";
import { ProductCard } from "@/components/ProductCard";
import { InsightCard } from "@/components/InsightCard";
import { FrayerSummaryBlock } from "@/components/FrayerSummaryBlock";
import { PageIndicator } from "@/components/PageIndicator";
import { ChatSequence, type SequenceItem } from "@/components/ChatSequence";
import { DayDivider } from "@/components/fin";
import { useScanSession } from "@/store/scan-session";
import {
  countLocatedNotCheaperRows,
  formatReceiptRows,
  locatedNotCheaperSentence,
  trueUnmatchedSentence,
} from "@/lib/receipt-display";
import { typingFor } from "@/lib/utils";
import type { ChatStepRequest, ChatStepResponse, MatchedProduct } from "@/types/api";

type Phase = "intro" | "progressive" | "summary";

interface RevealedPage {
  pageNum: number;
  items: SequenceItem[];
}

export default function ChatPage() {
  const router = useRouter();
  const session = useScanSession();
  const [phase, setPhase] = useState<Phase>("intro");
  const [pending, setPending] = useState(false);
  const [introDone, setIntroDone] = useState(false);
  const [summaryDone, setSummaryDone] = useState(false);
  const [pages, setPages] = useState<RevealedPage[]>([]);
  const [pageDones, setPageDones] = useState<Record<number, boolean>>({});
  /** Cumulative evidence counter across pages so each card gets a unique #. */
  const [revealedCount, setRevealedCount] = useState(0);

  useEffect(() => {
    if (!session.sessionId) router.replace("/");
  }, [session.sessionId, router]);

  const introItems = useMemo<SequenceItem[]>(() => {
    if (!session.sessionId) return [];
    const hasCheaperEvidence = session.products.length > 0;
    const locatedNotCheaperCount = countLocatedNotCheaperRows(session.unmatchedProducts);
    const parsedLineCount =
      session.intakeDiagnostics?.parsedLineCount ?? session.receiptLineCount;
    const intro = hasCheaperEvidence
      ? "טוב, עברתי על הקבלה שהעלאת. אני מציגה רק שורות שבהן מצאתי ראיה בטוחה למחיר זול יותר."
      : locatedNotCheaperCount > 0
        ? `טוב, עברתי על הקבלה שהעלאת. זיהיתי ${formatReceiptRows(locatedNotCheaperCount)}, אבל לא מצאתי מחיר זול יותר, אז אני לא מציגה חיסכון.`
      : "טוב, עברתי על הקבלה שהעלאת. לא מצאתי ראיה בטוחה למחיר זול יותר, אז אני לא מציגה חיסכון.";
    return [
      {
        key: "intro-message",
        typingMs: typingFor(intro),
        holdMs: 600,
        node: <MessageRow animate={false}>{intro}</MessageRow>,
      },
      {
        key: "intro-summary-card",
        // Heavy compose — Meital is "preparing the evidence".
        typingMs: 2800,
        // Hold so the ₪53.60 reveal lands before the CTA becomes active.
        holdMs: 1800,
        node: (
          <SummaryCard
            paidTotal={session.paidTotal!}
            fairTotal={session.fairTotal!}
            frayerTax={session.frayerTax!}
            frayerTaxPct={session.frayerTaxPct!}
            itemCount={session.itemCount!}
            receiptLineCount={parsedLineCount ?? undefined}
            unmatchedCount={session.unmatchedCount ?? undefined}
            locatedNotCheaperCount={locatedNotCheaperCount}
            outlierCount={session.outlierCount!}
          />
        ),
      },
    ];
  }, [
    session.fairTotal,
    session.frayerTax,
    session.frayerTaxPct,
    session.itemCount,
    session.intakeDiagnostics?.parsedLineCount,
    session.outlierCount,
    session.paidTotal,
    session.products.length,
    session.receiptLineCount,
    session.sessionId,
    session.unmatchedCount,
    session.unmatchedProducts,
  ]);

  const summaryItems = useMemo<SequenceItem[]>(() => {
    if (phase !== "summary" || !session.sessionId) return [];
    const hasCheaperEvidence = session.products.length > 0;
    if (!hasCheaperEvidence) {
      const locatedNotCheaperCount = countLocatedNotCheaperRows(session.unmatchedProducts);
      const trueUnmatchedCount = Math.max(
        (session.unmatchedCount ?? session.unmatchedProducts.length) - locatedNotCheaperCount,
        0
      );
      const done = "סיימתי לעבור על הקבלה.";
      const noSavings = "לא מצאתי ראיה בטוחה למחיר זול יותר.";
      const located =
        locatedNotCheaperCount > 0
          ? locatedNotCheaperSentence(locatedNotCheaperCount)
          : null;
      const unmatched =
        trueUnmatchedCount > 0
          ? trueUnmatchedSentence(trueUnmatchedCount)
          : null;
      const safety = "אני מעדיפה לפספס חיסכון מאשר להציג השוואה לא בטוחה.";
      const share = "אפשר לשתף את הבדיקה או לבדוק קבלה אחרת.";
      const items: SequenceItem[] = [
        {
          key: "summary-zero-done",
          typingMs: typingFor(done),
          node: <MessageRow animate={false}>{done}</MessageRow>,
        },
        {
          key: "summary-zero-no-savings",
          typingMs: typingFor(noSavings),
          holdMs: 700,
          node: <MessageRow animate={false}>{noSavings}</MessageRow>,
        },
      ];
      if (located) {
        items.push({
          key: "summary-zero-located",
          typingMs: typingFor(located),
          holdMs: 700,
          node: <MessageRow animate={false}>{located}</MessageRow>,
        });
      }
      if (unmatched) {
        items.push({
          key: "summary-zero-unmatched",
          typingMs: typingFor(unmatched),
          holdMs: 700,
          node: <MessageRow animate={false}>{unmatched}</MessageRow>,
        });
      }
      items.push(
        {
          key: "summary-zero-safety",
          typingMs: typingFor(safety),
          holdMs: 700,
          node: <MessageRow animate={false}>{safety}</MessageRow>,
        },
        {
          key: "summary-zero-share",
          typingMs: typingFor(share),
          node: <MessageRow animate={false}>{share}</MessageRow>,
        },
      );
      return items;
    }

    const done = "סיימתי לעבור על הכל.";
    const sit = "כדאי לשבת רגע.";
    const tail = "זה חופשה ביוון. או ביטוח רכב. או חודשיים של ארנונה 😮‍💨";
    const share = "נשתף את זה? אולי עוד אנשים צריכים לדעת 💛";
    return [
      {
        key: "summary-msg",
        typingMs: typingFor(done),
        node: <MessageRow animate={false}>{done}</MessageRow>,
      },
      {
        key: "summary-sit",
        typingMs: typingFor(sit),
        holdMs: 700,
        node: <MessageRow animate={false}>{sit}</MessageRow>,
      },
      {
        key: "summary-block",
        // The block has yearly projection + 5 offenders — biggest single
        // reveal of the chat. Compose slowly, then hold so the ₪2,860
        // verdict lands before the closing lines start.
        typingMs: 3600,
        holdMs: 2200,
        node: (
          <FrayerSummaryBlock
            frayerTax={session.frayerTax!}
            topOutliers={session.topOutliers}
            annualProjection={session.annualProjection!}
          />
        ),
      },
      {
        key: "summary-tail",
        typingMs: typingFor(tail),
        holdMs: 800,
        node: <MessageRow animate={false}>{tail}</MessageRow>,
      },
      {
        key: "summary-share",
        typingMs: typingFor(share),
        node: <MessageRow animate={false}>{share}</MessageRow>,
      },
    ];
  }, [
    phase,
    session.annualProjection,
    session.frayerTax,
    session.products.length,
    session.sessionId,
    session.topOutliers,
    session.unmatchedCount,
    session.unmatchedProducts,
  ]);

  if (!session.sessionId) return null;

  async function fetchNextPage() {
    if (!session.sessionId) return;
    setPending(true);
    try {
      const body: ChatStepRequest = {
        sessionId: session.sessionId,
        page: session.currentPage,
      };
      const res = await fetch("/api/chat-step", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`chat-step failed: ${res.status}`);
      const data = (await res.json()) as ChatStepResponse;

      const { items, nextCount } = buildPageItems(data, revealedCount);
      setRevealedCount(nextCount);
      setPages((p) => [...p, { pageNum: data.page, items }]);
      session.appendRevealedProducts(data.products);
      session.setPagination(data.page + 1, data.totalPages);
      if (phase === "intro") setPhase("progressive");
    } catch (err) {
      console.error(err);
      router.push("/error?code=OCR_FAILED");
    } finally {
      setPending(false);
    }
  }

  const isFinalRevealed =
    session.totalPages > 0 && session.currentPage >= session.totalPages;
  const lastPage = pages[pages.length - 1];
  const lastPageDone = lastPage ? pageDones[lastPage.pageNum] : true;
  const sequenceBusy =
    (phase === "intro" && !introDone) ||
    (phase === "progressive" && !lastPageDone) ||
    (phase === "summary" && !summaryDone);

  const remaining =
    session.products.length - session.revealedProducts.length;
  const hasCheaperEvidence = session.products.length > 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-cream">
      <ChatHeader
        subtitle={
          phase === "summary"
            ? "סיכום הקבלה"
            : phase === "progressive"
              ? `${session.currentPage} מתוך ${session.totalPages}`
              : "חושפת בזמן אמת"
        }
        onClose={() => router.push("/")}
        compact={phase === "summary"}
      />

      <ChatScrollPad>
        <DayDivider>זה עתה</DayDivider>

        <ChatSequence items={introItems} onComplete={() => setIntroDone(true)} />

        {pages.map((page) => (
          <Fragment key={page.pageNum}>
            <PageIndicator
              page={page.pageNum + 1}
              total={session.totalPages || 1}
            />
            <ChatSequence
              items={page.items}
              onComplete={() =>
                setPageDones((d) => ({ ...d, [page.pageNum]: true }))
              }
            />
          </Fragment>
        ))}

        {phase === "summary" && (
          <ChatSequence
            items={summaryItems}
            onComplete={() => setSummaryDone(true)}
          />
        )}
      </ChatScrollPad>

      {phase === "intro" && (
        <ChatInputBar
          ctaText={hasCheaperEvidence ? "ספרי לי עוד" : "לסיכום"}
          onCta={hasCheaperEvidence ? fetchNextPage : () => setPhase("summary")}
          disabled={pending || sequenceBusy}
        />
      )}
      {phase === "progressive" && !isFinalRevealed && (
        <ChatInputBar
          ctaText={remainingLabel(remaining)}
          onCta={fetchNextPage}
          secondaryText="לדילוג לסיכום"
          onSecondary={() => setPhase("summary")}
          disabled={pending || sequenceBusy}
        />
      )}
      {phase === "progressive" && isFinalRevealed && (
        <ChatInputBar
          ctaText="לסיכום"
          onCta={() => setPhase("summary")}
          disabled={pending || sequenceBusy}
        />
      )}
      {phase === "summary" && (
        <ChatInputBar
          ctaText="שיתוף"
          onCta={() => router.push("/share")}
          secondaryText="קבלה אחרת"
          onSecondary={() => {
            session.reset();
            router.push("/scan");
          }}
          disabled={sequenceBusy}
        />
      )}
    </div>
  );
}

/* ─── Helpers ────────────────────────────────────────────────────────────── */

function buildPageItems(
  data: ChatStepResponse,
  startingCount: number
): { items: SequenceItem[]; nextCount: number } {
  const items: SequenceItem[] = [];
  let count = startingCount;

  const intro = openerFor(data.products);
  items.push({
    key: `p${data.page}-msg`,
    typingMs: typingFor(intro),
    holdMs: 500,
    node: <MessageRow animate={false}>{intro}</MessageRow>,
  });

  for (const p of data.products) {
    count += 1;
    const hasInsight = p.hasInsight && !!p.insight;
    items.push({
      key: `p${data.page}-prod-${p.id}`,
      // Evidence cards: heavier compose. With insight following → hold less
      // so the insight feels like the natural follow-up.
      typingMs: hasInsight ? 2400 : 2000,
      holdMs: hasInsight ? 900 : 1100,
      node: (
        <ProductCard
          product={p}
          evidenceNum={count}
          showVerdict={p.hasInsight}
          stamp={p.hasInsight ? { text: "מונופול" } : null}
        />
      ),
    });
    if (hasInsight && p.insight) {
      items.push({
        key: `p${data.page}-ins-${p.id}`,
        // Multiplier 1.2: editorial aside, slightly more deliberate than a
        // chatty line.
        typingMs: typingFor(p.insight.text ?? "", 1.2),
        holdMs: 900,
        node: (
          <InsightCard category={p.insight.category} text={p.insight.text} />
        ),
      });
    }
  }
  return { items, nextCount: count };
}

function openerFor(products: MatchedProduct[]): string {
  if (products.length === 0) return "אין עוד ראיה זולה בטוחה להציג.";
  const hasInsight = products.some((p) => p.hasInsight);
  if (hasInsight) return "הא, מצאתי משהו שכואב.";
  if (products.length === 1) return "הנה עוד ראיה זולה שמצאתי.";
  return `הנה ${products.length} ראיות זולות נוספות.`;
}

function remainingLabel(remaining: number) {
  if (remaining <= 0) return "לסיכום";
  if (remaining === 1) return "ראיה אחת";
  return `עוד ${Math.min(remaining, 2)} ראיות`;
}
