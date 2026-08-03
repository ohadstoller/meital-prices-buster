"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ChatHeader } from "@/components/ChatHeader";
import { ChatScrollPad } from "@/components/ChatScrollPad";
import { ChatInputBar } from "@/components/ChatInputBar";
import { MessageRow } from "@/components/MessageRow";
import { SummaryCard } from "@/components/SummaryCard";
import { ProductCard } from "@/components/ProductCard";
import { InsightCard } from "@/components/InsightCard";
import { FrayerSummaryBlock } from "@/components/FrayerSummaryBlock";
import { ChatSequence, type SequenceItem } from "@/components/ChatSequence";
import { DayDivider } from "@/components/fin";
import { useScanSession } from "@/store/scan-session";
import { revealOpenerFor } from "./reveal-copy";
import {
  countLocatedNotCheaperRows,
  locatedNotCheaperSentence,
  trueUnmatchedSentence,
} from "@/lib/receipt-display";
import { logClientError } from "@/lib/client-logging";
import { shouldShowInsight } from "@/lib/product-insight-presentation";
import { typingFor } from "@/lib/utils";
import type { ChatStepRequest, ChatStepResponse } from "@/types/api";
import type { ScanResponse } from "@/types/api";

interface RevealedPage {
  pageNum: number;
  items: SequenceItem[];
}

export default function ChatPage() {
  const router = useRouter();
  const search = useSearchParams();
  const session = useScanSession();
  const [hydrationDone, setHydrationDone] = useState(false);
  const [pending, setPending] = useState(false);
  const phase = session.chatPhase;
  const introDone = session.chatIntroDone;
  const summaryDone = session.chatSummaryDone;
  const pageDones = session.chatPageDones;
  const sessionIdFromUrl = search.get("sessionId")?.trim() ?? "";
  const setScanResult = session.setScanResult;

  useEffect(() => {
    if (session.sessionId || !sessionIdFromUrl) return;

    let cancelled = false;

    void fetch("/api/scan-session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sessionId: sessionIdFromUrl }),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`scan-session failed: ${res.status}`);
        return (await res.json()) as ScanResponse;
      })
      .then((result) => {
        if (!cancelled) setScanResult(result);
      })
      .catch(() => {
        if (!cancelled) router.replace("/");
      })
      .finally(() => {
        if (!cancelled) setHydrationDone(true);
      });

    return () => {
      cancelled = true;
    };
  }, [router, session.sessionId, sessionIdFromUrl, setScanResult]);

  useEffect(() => {
    if (session.sessionId) return;
    if (sessionIdFromUrl && !hydrationDone) return;
    router.replace("/");
  }, [hydrationDone, router, session.sessionId, sessionIdFromUrl]);

  const introItems = useMemo<SequenceItem[]>(() => {
    if (!session.sessionId) return [];
    const locatedNotCheaperCount = countLocatedNotCheaperRows(session.unmatchedProducts);
    const parsedLineCount =
      session.intakeDiagnostics?.parsedLineCount ?? session.receiptLineCount;
    const intro = "טוב, עברתי על הקבלה שלך. יש לנו על מה לדבר…";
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
    session.receiptLineCount,
    session.sessionId,
    session.unmatchedCount,
    session.unmatchedProducts,
  ]);

  const pages = useMemo<RevealedPage[]>(() => {
    return session.chatPages.map((page, index) => {
      const startingCount = session.chatPages
        .slice(0, index)
        .reduce((total, previousPage) => total + previousPage.products.length, 0);
      const { items } = buildPageItems(
        {
          page: page.pageNum,
          totalPages: page.totalPages,
          products: page.products,
          isFinalPage: page.isFinalPage,
        },
        startingCount
      );
      return { pageNum: page.pageNum, items };
    });
  }, [session.chatPages]);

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
      const noSavings = "לא מצאתי משהו זול יותר.";
      const located =
        locatedNotCheaperCount > 0
          ? locatedNotCheaperSentence(locatedNotCheaperCount)
          : null;
      const unmatched =
        trueUnmatchedCount > 0
          ? trueUnmatchedSentence(trueUnmatchedCount)
          : null;
      const safety = "אני לא מנחשת חיסכון.";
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
    const tail = "זה קרה בקבלה אחת.";
    const share = "עוד אנשים צריכים לדעת.";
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
        // Biggest single reveal of the chat: compose slowly, then hold so the
        // current-receipt total lands before the closing lines start.
        typingMs: 3600,
        holdMs: 2200,
        node: (
          <FrayerSummaryBlock
            frayerTax={session.frayerTax!}
            topOutliers={session.topOutliers}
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

      const { nextCount } = buildPageItems(data, session.chatRevealedCount);
      session.appendChatPage(
        {
          pageNum: data.page,
          totalPages: data.totalPages,
          products: data.products,
          isFinalPage: data.isFinalPage,
        },
        nextCount
      );
      session.appendRevealedProducts(data.products);
      session.setPagination(data.page + 1, data.totalPages);
      if (phase === "intro") session.setChatPhase("progressive");
    } catch (err) {
      logClientError(err);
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
              : "אונליין"
        }
        onClose={() => router.push("/")}
        compact={phase === "summary"}
      />

      <ChatScrollPad showScrollHint>
        <DayDivider>זה עתה</DayDivider>

        {introDone ? (
          <StaticSequence items={introItems} />
        ) : (
          <ChatSequence
            items={introItems}
            onComplete={() => session.setChatIntroDone(true)}
          />
        )}

        {pages.map((page) => (
          <Fragment key={page.pageNum}>
            {pageDones[page.pageNum] ? (
              <StaticSequence items={page.items} />
            ) : (
              <ChatSequence
                items={page.items}
                onComplete={() => session.setChatPageDone(page.pageNum, true)}
              />
            )}
          </Fragment>
        ))}

        {phase === "summary" && (
          summaryDone ? (
            <StaticSequence items={summaryItems} />
          ) : (
            <ChatSequence
              items={summaryItems}
              onComplete={() => session.setChatSummaryDone(true)}
            />
          )
        )}
      </ChatScrollPad>

      {phase === "intro" && (
        <ChatInputBar
          ctaText={hasCheaperEvidence ? "ספרי לי עוד" : "לסיכום"}
          onCta={
            hasCheaperEvidence
              ? fetchNextPage
              : () => session.setChatPhase("summary")
          }
          disabled={pending || sequenceBusy}
        />
      )}
      {phase === "progressive" && !isFinalRevealed && (
        <ChatInputBar
          ctaText={remainingLabel(remaining)}
          onCta={fetchNextPage}
          secondaryText="לדילוג לסיכום"
          onSecondary={() => session.setChatPhase("summary")}
          disabled={pending || sequenceBusy}
        />
      )}
      {phase === "progressive" && isFinalRevealed && (
        <ChatInputBar
          ctaText="לסיכום"
          onCta={() => session.setChatPhase("summary")}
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

function StaticSequence({ items }: { items: SequenceItem[] }) {
  return (
    <>
      {items.map((item) => (
        <Fragment key={item.key}>{item.node}</Fragment>
      ))}
    </>
  );
}

function buildPageItems(
  data: ChatStepResponse,
  startingCount: number
): { items: SequenceItem[]; nextCount: number } {
  const items: SequenceItem[] = [];
  let count = startingCount;

  const intro = revealOpenerFor(data.products, data.page);
  items.push({
    key: `p${data.page}-msg`,
    typingMs: typingFor(intro),
    holdMs: 500,
    node: <MessageRow animate={false}>{intro}</MessageRow>,
  });

  for (const p of data.products) {
    count += 1;
    const hasMatchedInsight = p.hasInsight;
    const showInsight = shouldShowInsight(p);
    items.push({
      key: `p${data.page}-prod-${p.id}`,
      // Evidence cards: heavier compose. With insight following → hold less
      // so the insight feels like the natural follow-up.
      typingMs: showInsight ? 2400 : 2000,
      holdMs: showInsight ? 900 : 1100,
      node: (
        <ProductCard
          product={p}
          evidenceNum={count}
          showVerdict={hasMatchedInsight}
          stamp={showInsight ? { text: "מונופול" } : null}
        />
      ),
    });
    if (showInsight && p.insight) {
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

function remainingLabel(remaining: number) {
  if (remaining <= 0) return "לסיכום";
  return "עוד משהו";
}
