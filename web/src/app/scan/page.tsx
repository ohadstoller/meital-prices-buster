"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "motion/react";
import { useScanSession } from "@/store/scan-session";
import { EvidenceBubble, Kicker } from "@/components/fin";

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/heic", "image/heif"];

export default function UploadPicker() {
  const router = useRouter();
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const setUploadPreview = useScanSession((s) => s.setUploadPreview);

  const handleFile = useCallback((file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      router.push("/error?code=FILE_TOO_LARGE");
      return;
    }
    if (!ACCEPTED_TYPES.includes(file.type)) {
      router.push("/error?code=BAD_PHOTO");
      return;
    }
    const url = URL.createObjectURL(file);
    setUploadPreview(url, file);
    router.push("/scan/preview");
  }, [router, setUploadPreview]);

  useEffect(() => {
    const inputs = [cameraRef.current, galleryRef.current].filter(
      (input): input is HTMLInputElement => input !== null,
    );
    const removers = inputs.map((input) => {
      const handleInput = () => handleFile(input.files?.[0]);
      input.addEventListener("change", handleInput);
      return () => {
        input.removeEventListener("change", handleInput);
      };
    });
    return () => {
      removers.forEach((remove) => remove());
    };
  }, [handleFile]);

  return (
    <main dir="rtl" className="flex min-h-0 flex-1 flex-col bg-cream">
      {/* Top bar */}
      <header className="flex shrink-0 items-center gap-3 border-b border-ink-08 px-4.5 py-2.5">
        <Link
          href="/"
          aria-label="חזרה"
          className="inline-flex h-7 w-7 items-center justify-center text-lg text-ink-70"
          style={{ transform: "scaleX(-1)" }}
        >
          ‹
        </Link>
        <h1 className="flex-1 text-center font-display text-[15px] font-bold text-ink">
          העלאת קבלה
        </h1>
        <span className="w-7" />
      </header>

      <div className="flex flex-1 flex-col gap-3.5 px-4.5 py-5">
        <div className="text-center">
          <Kicker color="var(--color-ink-50)">שלב 1 מתוך 3</Kicker>
          <h2
            className="mt-1.5 font-display text-[22px] font-extrabold text-ink"
            style={{ letterSpacing: "-0.5px" }}
          >
            איך נעלה את הקבלה?
          </h2>
        </div>

        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
        />
        <input
          ref={galleryRef}
          type="file"
          accept="image/*"
          className="hidden"
        />

        {/* Primary tile — camera */}
        <motion.button
          type="button"
          onClick={() => cameraRef.current?.click()}
          whileTap={{ scale: 0.98 }}
          whileHover={{ y: -2 }}
          transition={{ type: "spring", stiffness: 360, damping: 22 }}
          className="mt-1 flex items-center gap-3.5 rounded-2xl bg-ink px-4.5 py-5 text-right text-cream shadow-sm"
        >
          <span
            aria-hidden
            className="flex h-13 w-13 shrink-0 items-center justify-center rounded-xl bg-mustard text-[24px] text-ink"
            style={{ width: 52, height: 52, borderRadius: 12 }}
          >
            📷
          </span>
          <span className="flex-1">
            <span className="block font-display text-[16px] font-bold">
              צילום קבלה
            </span>
            <span className="mt-0.5 block text-[12px] font-medium text-cream/70">
              מצלמת המכשיר · הכי מהיר
            </span>
          </span>
          <span
            className="font-latin text-[18px] font-extrabold text-mustard"
            aria-hidden
          >
            ←
          </span>
        </motion.button>

        {/* Secondary tile — gallery */}
        <motion.button
          type="button"
          onClick={() => galleryRef.current?.click()}
          whileTap={{ scale: 0.98 }}
          transition={{ type: "spring", stiffness: 360, damping: 22 }}
          className="flex items-center gap-3.5 rounded-2xl border-[1.5px] border-ink bg-cream px-4.5 py-4 text-right text-ink"
        >
          <span
            aria-hidden
            className="flex shrink-0 items-center justify-center rounded-xl bg-cream-deep text-[20px]"
            style={{ width: 44, height: 44, borderRadius: 10 }}
          >
            🖼️
          </span>
          <span className="flex-1">
            <span className="block font-display text-[15px] font-bold">
              בחירה מהגלריה
            </span>
            <span className="mt-0.5 block text-[11px] font-medium text-ink-70">
              אם כבר צילמת
            </span>
          </span>
        </motion.button>

        <div className="flex-1" />

        {/* Tip card */}
        <EvidenceBubble className="!max-w-full px-3.5 py-3">
          <div className="flex items-start gap-2">
            <span className="text-[16px] leading-tight" aria-hidden>
              💡
            </span>
            <div>
              <Kicker className="mb-1">טיפ</Kicker>
              <p className="text-[12px] font-medium leading-relaxed text-ink">
                כדאי לוודא שכל הקבלה נראית, שהאור טוב, ושהטקסט חד. צילום ברור
                עוזר לי לדייק יותר.
              </p>
            </div>
          </div>
        </EvidenceBubble>
      </div>
    </main>
  );
}
