"use client";

import { useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { useScanSession } from "@/store/scan-session";
import { ReceiptPlaceholder } from "@/components/ReceiptPlaceholder";
import { FooterButtons, Kicker } from "@/components/fin";

export default function ReceiptPreview() {
  const router = useRouter();
  const previewUrl = useScanSession((s) => s.uploadPreviewUrl);

  useEffect(() => {
    if (!previewUrl) router.replace("/scan");
  }, [previewUrl, router]);

  return (
    <main dir="rtl" className="flex min-h-0 flex-1 flex-col bg-cream">
      <header className="flex shrink-0 items-center gap-3 border-b border-ink-08 px-4.5 py-2.5">
        <Link
          href="/scan"
          aria-label="חזרה"
          className="inline-flex h-7 w-7 items-center justify-center text-lg text-ink-70"
          style={{ transform: "scaleX(-1)" }}
        >
          ‹
        </Link>
        <h1 className="flex-1 text-center font-display text-[15px] font-bold text-ink">
          תצוגה מקדימה
        </h1>
        <span className="w-7" />
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3 px-4.5 pt-4 pb-3">
        <div className="text-center">
          <Kicker color="var(--color-ink-50)">שלב 2 מתוך 3</Kicker>
          <h2
            className="mt-1.5 font-display text-[19px] font-extrabold text-ink"
            style={{ letterSpacing: "-0.4px" }}
          >
            הקבלה ברורה?
          </h2>
        </div>

        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.32, ease: "easeOut" }}
          className="relative flex flex-1 items-center justify-center overflow-hidden rounded-2xl bg-cream-deep p-4"
          style={{ border: "2px solid var(--color-ink)" }}
        >
          {/* Corner brackets */}
          <CornerBracket position="tr" />
          <CornerBracket position="tl" />
          <CornerBracket position="br" />
          <CornerBracket position="bl" />

          <div
            className="absolute top-3 left-3 bg-ink px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-cream"
            style={{ letterSpacing: "0.1em" }}
          >
            הקבלה שהועלתה
          </div>

          {previewUrl ? (
            <Image
              src={previewUrl}
              alt="תצוגה מקדימה של הקבלה"
              width={300}
              height={420}
              unoptimized
              className="max-h-full w-auto rounded-sm border border-ink-30 object-contain shadow-sm"
            />
          ) : (
            <ReceiptPlaceholder />
          )}
        </motion.div>

        <p className="text-center text-[12px] font-medium leading-snug text-ink-70">
          אם הטקסט מטושטש או חתוך — כדאי לצלם שוב.
        </p>
      </div>

      <FooterButtons
        ghost="צילום מחדש"
        primary="ניתוח"
        onGhost={() => router.push("/scan")}
        onPrimary={() => router.push("/scan/processing")}
        ghostFlex={1}
        primaryFlex={1.3}
      />
    </main>
  );
}

function CornerBracket({
  position,
}: {
  position: "tr" | "tl" | "br" | "bl";
}) {
  const positions: Record<
    "tr" | "tl" | "br" | "bl",
    {
      top?: number;
      bottom?: number;
      left?: number;
      right?: number;
      borders: { t?: boolean; r?: boolean; b?: boolean; l?: boolean };
    }
  > = {
    tr: { top: 8, right: 8, borders: { t: true, r: true } },
    tl: { top: 8, left: 8, borders: { t: true, l: true } },
    br: { bottom: 8, right: 8, borders: { b: true, r: true } },
    bl: { bottom: 8, left: 8, borders: { b: true, l: true } },
  };
  const p = positions[position];
  return (
    <span
      aria-hidden
      className="absolute"
      style={{
        top: p.top,
        bottom: p.bottom,
        left: p.left,
        right: p.right,
        width: 14,
        height: 14,
        borderTop: p.borders.t ? "1.5px solid var(--color-ink)" : "none",
        borderRight: p.borders.r ? "1.5px solid var(--color-ink)" : "none",
        borderBottom: p.borders.b ? "1.5px solid var(--color-ink)" : "none",
        borderLeft: p.borders.l ? "1.5px solid var(--color-ink)" : "none",
      }}
    />
  );
}
