"use client";

import Image from "next/image";
import { AnimatePresence, motion } from "motion/react";
import { Kicker } from "@/components/fin";
import { SharePNGPreview } from "./SharePNGPreview";

interface Props {
  open: boolean;
  onClose: () => void;
  onWhatsApp: () => void;
  onDownload: () => void;
  onCopy: () => void;
  storeName?: string;
  amount?: number;
  pct?: number;
  offenders?: Array<{ name: string; diff: number }>;
  imageUrl?: string | null;
}

/** Bottom-sheet share modal with WhatsApp / Download / Copy targets. */
export function ShareSheet({
  open,
  onClose,
  onWhatsApp,
  onDownload,
  onCopy,
  storeName,
  amount,
  pct,
  offenders,
  imageUrl,
}: Props) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="share-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="absolute inset-0 z-40 flex items-end bg-ink/45"
          onClick={onClose}
        >
          <motion.div
            key="share-sheet"
            initial={{ y: 320 }}
            animate={{ y: 0 }}
            exit={{ y: 320 }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            dir="rtl"
            className="w-full rounded-t-3xl bg-cream px-5 pb-6 pt-3.5 shadow-[0_-8px_24px_rgba(0,0,0,0.18)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto h-1 w-10 rounded-full bg-ink-15" aria-hidden />

            <div className="mt-3">
              <Kicker color="var(--color-ink-50)">שיתוף</Kicker>
              <h2
                className="mt-1 font-display text-[20px] font-extrabold text-ink"
                style={{ letterSpacing: "-0.4px" }}
              >
                שליחת העדות
              </h2>
            </div>

            <div className="mt-3">
              {imageUrl ? (
                <Image
                  src={imageUrl}
                  alt="תמונת השיתוף"
                  width={540}
                  height={675}
                  unoptimized
                  className="h-auto w-full rounded-lg border-2 border-ink"
                />
              ) : (
                <SharePNGPreview
                  small
                  storeName={storeName}
                  amount={amount}
                  pct={pct}
                  offenders={offenders}
                />
              )}
            </div>

            <div className="mt-3 flex gap-1.5">
              <ShareTarget label="וואטסאפ" icon="💬" primary onClick={onWhatsApp} />
              <ShareTarget label="הורדה" icon="↓" onClick={onDownload} />
              <ShareTarget label="העתקה" icon="⧉" onClick={onCopy} />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function ShareTarget({
  label,
  icon,
  primary,
  onClick,
}: {
  label: string;
  icon: string;
  primary?: boolean;
  onClick: () => void;
}) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileTap={{ scale: 0.96 }}
      className={
        "flex-1 rounded-xl px-2 py-3 text-center transition-colors " +
        (primary
          ? "bg-ink text-cream hover:bg-ink-85"
          : "border-[1.5px] border-ink bg-cream text-ink hover:bg-ink-08")
      }
    >
      <div className="text-[18px] leading-none" aria-hidden>
        {icon}
      </div>
      <div className="mt-1.5 text-[11px] font-semibold">{label}</div>
    </motion.button>
  );
}
