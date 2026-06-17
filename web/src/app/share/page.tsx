"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { motion } from "motion/react";
import { ChatHeader } from "@/components/ChatHeader";
import { ChatScrollPad } from "@/components/ChatScrollPad";
import { ChatInputBar } from "@/components/ChatInputBar";
import { MessageRow } from "@/components/MessageRow";
import { SharePNGPreview } from "@/components/SharePNGPreview";
import { ShareSheet } from "@/components/ShareSheet";
import { useScanSession } from "@/store/scan-session";
import type { ShareRequest } from "@/types/api";

export default function SharePage() {
  const router = useRouter();
  const session = useScanSession();
  const [pngUrl, setPngUrl] = useState<string | null>(null);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!session.sessionId) {
      router.replace("/");
      return;
    }
    let revoked = false;
    (async () => {
      try {
        const body: ShareRequest = { sessionId: session.sessionId! };
        const res = await fetch("/api/share", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!res.ok) throw new Error(`share failed: ${res.status}`);
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        if (!revoked) {
          setPngUrl(url);
          setPending(false);
        }
      } catch (e) {
        console.error(e);
        setError(e instanceof Error ? e.message : "unknown");
        setPending(false);
      }
    })();
    return () => {
      revoked = true;
      if (pngUrl) URL.revokeObjectURL(pngUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.sessionId]);

  function handleDownload() {
    if (!pngUrl) return;
    const a = document.createElement("a");
    a.href = pngUrl;
    a.download = "meital-receipt-check.png";
    a.click();
  }

  function handleWhatsApp() {
    if (!pngUrl) return;
    if (typeof navigator !== "undefined" && "share" in navigator) {
      fetch(pngUrl)
        .then((r) => r.blob())
        .then((blob) => {
          const file = new File([blob], "meital-receipt-check.png", {
            type: "image/png",
          });
          navigator
            .share({ files: [file], text: "כמה כסף הלך מיותר בקבלה אחת" })
            .catch(() => handleDownload());
        });
    } else {
      const text = encodeURIComponent("כמה כסף הלך מיותר בקבלה אחת");
      window.open(`https://wa.me/?text=${text}`, "_blank");
    }
  }

  async function handleCopy() {
    const text = `בקבלה הזאת הלכו ₪${session.frayerTax?.toFixed(2)} מיותר. מיטל מכסחת המחירים → meital.app`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard not available */
    }
  }

  const offenders = session.topOutliers.slice(0, 3);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-cream">
      <ChatHeader subtitle="סיימנו" onClose={() => router.push("/")} compact />

      <ChatScrollPad>
        <MessageRow animate={false}>הנה התמונה. אפשר לשלוח אותה לקבוצה 💛</MessageRow>

        <div className="self-start flex w-full max-w-[78%] flex-col gap-2">
          <motion.div
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.35, ease: "easeOut" }}
            className="overflow-hidden"
            style={{ borderRadius: 8 }}
          >
            {pending ? (
              <div className="flex aspect-[4/5] items-center justify-center bg-cream-deep text-[11px] font-medium text-ink-50">
                מייצרת תמונה...
              </div>
            ) : pngUrl ? (
              <div className="relative">
                <SharePNGPreview
                  small
                  storeName={session.store?.chain ?? "שופרסל"}
                  amount={session.frayerTax ?? 0}
                  pct={session.frayerTaxPct ?? 0}
                  offenders={offenders.map((o) => ({ name: o.name, diff: o.diff }))}
                />
                {/* Hidden real PNG for download */}
                <Image
                  src={pngUrl}
                  alt=""
                  width={1}
                  height={1}
                  unoptimized
                  className="sr-only"
                />
              </div>
            ) : (
              <div className="flex aspect-[4/5] items-center justify-center bg-cream-deep text-[11px] font-medium text-red">
                {error ?? "שגיאה"}
              </div>
            )}
          </motion.div>

          <div className="flex gap-1.5">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={handleDownload}
              disabled={!pngUrl}
              className="flex-1 rounded-full border-[1.5px] border-ink bg-cream px-3 py-2 text-[11px] font-medium text-ink transition hover:bg-ink-08 disabled:opacity-50"
            >
              שמירה
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => setSheetOpen(true)}
              disabled={!pngUrl}
              className="flex-1 rounded-full bg-ink px-3 py-2 text-[11px] font-bold text-cream transition hover:bg-ink-85 disabled:opacity-50"
            >
              וואטסאפ ←
            </motion.button>
          </div>
        </div>

        <MessageRow animate={false}>
          אפשר להמשיך עם עוד קבלה 👀
        </MessageRow>

        {copied && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="self-center rounded-full bg-ink px-3 py-1.5 text-[11px] font-medium text-cream"
          >
            הועתק ללוח 💛
          </motion.div>
        )}
      </ChatScrollPad>

      <ChatInputBar
        ctaText="קבלה חדשה"
        onCta={() => {
          session.reset();
          router.push("/scan");
        }}
        secondaryText="סיימתי"
        onSecondary={() => router.push("/")}
      />

      <ShareSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        onWhatsApp={() => {
          setSheetOpen(false);
          handleWhatsApp();
        }}
        onDownload={() => {
          setSheetOpen(false);
          handleDownload();
        }}
        onCopy={() => {
          setSheetOpen(false);
          handleCopy();
        }}
        storeName={session.store?.chain}
        amount={session.frayerTax ?? 0}
        pct={session.frayerTaxPct ?? 0}
        offenders={offenders.map((o) => ({ name: o.name, diff: o.diff }))}
      />
    </div>
  );
}
