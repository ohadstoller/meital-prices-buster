"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { motion } from "motion/react";
import { ChatHeader } from "@/components/ChatHeader";
import { ChatScrollPad } from "@/components/ChatScrollPad";
import { ChatInputBar } from "@/components/ChatInputBar";
import { MessageRow } from "@/components/MessageRow";
import { ShareSheet } from "@/components/ShareSheet";
import {
  MEITAL_SHARE_AVATAR_SRC,
  SHARE_DOMAIN,
  SHARE_TITLE,
  SHARE_URL,
} from "@/lib/share-branding";
import { logClientError } from "@/lib/client-logging";
import { useScanSession } from "@/store/scan-session";

const SHARE_FILENAME = "meital-receipt-check.png";
const SHARE_CARD_WIDTH = 1080;
const SHARE_CARD_HEIGHT = 1350;

export default function SharePage() {
  const router = useRouter();
  const session = useScanSession();
  const [pngUrl, setPngUrl] = useState<string | null>(null);
  const [pngBlob, setPngBlob] = useState<Blob | null>(null);
  const [pending, setPending] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const offenders = useMemo(
    () => session.topOutliers.slice(0, 3).map((o) => ({ name: o.name, diff: o.diff })),
    [session.topOutliers],
  );
  const offenderKey = offenders.map((o) => `${o.name}:${o.diff}`).join("|");

  useEffect(() => {
    if (!session.sessionId) {
      router.replace("/");
      return;
    }
    let active = true;
    let objectUrl: string | null = null;
    (async () => {
      try {
        const blob = await renderShareCardBlob({
          storeName: session.store?.chain ?? "שופרסל",
          amount: session.frayerTax ?? 0,
          pct: session.frayerTaxPct ?? 0,
          offenders,
        });
        objectUrl = URL.createObjectURL(blob);
        if (!active) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        setPngBlob(blob);
        setPngUrl(objectUrl);
        setPending(false);
      } catch (e) {
        logClientError(e);
        if (!active) return;
        setError(e instanceof Error ? e.message : "unknown");
        setPending(false);
      }
    })();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.sessionId, session.store?.chain, session.frayerTax, session.frayerTaxPct, offenderKey]);

  function handleDownload() {
    if (!pngUrl) return;
    const a = document.createElement("a");
    a.href = pngUrl;
    a.download = SHARE_FILENAME;
    a.click();
  }

  function handleWhatsApp() {
    if (!pngBlob) return;
    const file = new File([pngBlob], SHARE_FILENAME, {
      type: "image/png",
    });
    const shareData: ShareData = {
      title: SHARE_TITLE,
      text: buildShareCaption(session.frayerTax ?? 0),
      url: SHARE_URL,
      files: [file],
    };
    if (typeof navigator !== "undefined" && "share" in navigator) {
      const canShareFiles =
        !("canShare" in navigator) || navigator.canShare?.(shareData) === true;
      if (canShareFiles) {
        navigator.share(shareData).catch(() => handleDownload());
        return;
      }

      const fileOnlyShareData: ShareData = { files: [file] };
      const canShareFileOnly = navigator.canShare?.(fileOnlyShareData) === true;
      if (canShareFileOnly) {
        navigator.share(fileOnlyShareData).catch(() => handleDownload());
        return;
      }
    }
    handleDownload();
  }

  async function handleCopy() {
    const text = buildShareText(session.frayerTax ?? 0);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard not available */
    }
  }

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
              <div className="relative overflow-hidden rounded-lg border-2 border-ink">
                <Image
                  src={pngUrl}
                  alt="תמונת השיתוף"
                  width={540}
                  height={675}
                  unoptimized
                  className="h-auto w-full"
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
          אפשר לחזור לסיכום או לבדוק קבלה חדשה.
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
        ctaText="חזרה לסיכום"
        onCta={() => router.push("/chat")}
        secondaryText="קבלה חדשה"
        onSecondary={() => {
          session.reset();
          router.push("/scan");
        }}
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
        offenders={offenders}
        imageUrl={pngUrl}
      />
    </div>
  );
}

interface ShareCardInput {
  storeName: string;
  amount: number;
  pct: number;
  offenders: Array<{ name: string; diff: number }>;
}

async function renderShareCardBlob(input: ShareCardInput) {
  const canvas = document.createElement("canvas");
  canvas.width = SHARE_CARD_WIDTH;
  canvas.height = SHARE_CARD_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");

  const avatar = await loadCanvasImage(MEITAL_SHARE_AVATAR_SRC);
  drawShareCard(ctx, input, avatar);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("png render failed"));
      }
    }, "image/png");
  });
}

function drawShareCard(
  ctx: CanvasRenderingContext2D,
  input: ShareCardInput,
  avatar: HTMLImageElement | null,
) {
  const colors = {
    cream: "#f5eede",
    paper: "#fffbf2",
    ink: "#242420",
    ink70: "#5f554b",
    mustard: "#e0b83f",
    red: "#b84230",
    line: "#d2c6b2",
  };

  ctx.fillStyle = colors.cream;
  ctx.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);
  roundedRect(ctx, 54, 54, 972, 1242, 26, colors.paper, colors.ink, 5);

  ctx.direction = "rtl";
  ctx.textAlign = "right";
  ctx.textBaseline = "alphabetic";

  if (avatar) {
    drawCircularImage(ctx, avatar, 928, 132, 34, colors.ink);
  } else {
    drawMonogramBadge(ctx, 928, 132, 34, colors);
  }
  drawText(ctx, "מיטל מכסחת המחירים", 872, 142, 42, 800, colors.ink);

  drawText(ctx, `סרקתי קבלה מ־${input.storeName || "הסופר"}`, 930, 226, 31, 700, colors.ink70);

  roundedRect(ctx, 118, 278, 844, 320, 16, colors.paper, colors.ink, 4);
  drawText(ctx, "גנבו ממני", 540, 350, 34, 800, colors.ink70, "center");
  drawHighlight(ctx, 282, 382, 516, 100, colors.mustard);
  drawText(ctx, `₪${formatShareMoney(input.amount)}`, 540, 466, 84, 900, colors.ink, "center");
  drawText(
    ctx,
    `${input.pct.toFixed(1)}% מעל הדבר הזול שמצאתי`,
    540,
    540,
    31,
    600,
    colors.ink70,
    "center",
  );

  drawText(ctx, "איפה שילמת יותר", 930, 690, 35, 800, colors.ink);
  ctx.fillStyle = colors.line;
  ctx.fillRect(118, 722, 844, 3);

  input.offenders.slice(0, 3).forEach((offender, index) => {
    const y = 796 + index * 104;
    const name = fitCanvasText(ctx, offender.name, 580, 31, 700);
    drawText(ctx, name, 930, y, 31, 700, colors.ink);
    drawText(ctx, `+₪${formatShareMoney(offender.diff)}`, 152, y, 34, 900, colors.red, "left");
  });

  ctx.fillStyle = colors.line;
  ctx.fillRect(118, 1128, 844, 3);
  drawText(ctx, `לבדיקת קבלה -> ${SHARE_DOMAIN}`, 540, 1212, 32, 800, colors.ink, "center");
}

function loadCanvasImage(src: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    if (typeof globalThis.Image === "undefined") {
      resolve(null);
      return;
    }

    const image = new globalThis.Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

function drawCircularImage(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  centerX: number,
  centerY: number,
  radius: number,
  stroke: string,
) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(image, centerX - radius, centerY - radius, radius * 2, radius * 2);
  ctx.restore();

  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

function drawMonogramBadge(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  radius: number,
  colors: { ink: string; paper: string },
) {
  ctx.fillStyle = colors.ink;
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.fill();
  drawText(ctx, "מ", centerX, centerY + 14, 40, 800, colors.paper, "center");
}

function drawHighlight(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string,
) {
  ctx.save();
  ctx.globalAlpha = 0.9;
  roundedRect(ctx, x, y, width, height, 10, color);
  ctx.restore();
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
  fill: string,
  stroke?: string,
  strokeWidth = 0,
) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke && strokeWidth > 0) {
    ctx.lineWidth = strokeWidth;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  weight: number,
  color: string,
  align: CanvasTextAlign = "right",
) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Arial, "Helvetica Neue", sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

function fitCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  size: number,
  weight: number,
) {
  ctx.font = `${weight} ${size}px Arial, "Helvetica Neue", sans-serif`;
  if (ctx.measureText(text).width <= maxWidth) return text;

  let fitted = text;
  while (fitted.length > 4 && ctx.measureText(`${fitted}…`).width > maxWidth) {
    fitted = fitted.slice(0, -1);
  }
  return `${fitted.trimEnd()}…`;
}

function formatShareMoney(value: number) {
  return value.toFixed(2);
}

function buildShareText(amount: number) {
  return `${buildShareCaption(amount)} → ${SHARE_URL}`;
}

function buildShareCaption(amount: number) {
  return `הכשלון של הממשלה עלה לי ₪${formatShareMoney(amount)} עכשיו בסופר. זמן לבדוק כמה זה עלה לך. ובעיקר למה.`;
}
