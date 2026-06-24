"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import { MeitalAvatar } from "@/components/MeitalAvatar";
import { ChatHeader } from "@/components/ChatHeader";
import { Kicker } from "@/components/fin";
import { useScanSession } from "@/store/scan-session";
import type { ApiError, ScanResponse, ErrorCode } from "@/types/api";

const STEPS = [
  "מעלה את הקבלה",
  "בודקת את מסלול ה־MVP",
  "טוענת נתוני מקור",
  "מכינה סיכום הדגמה",
];

export default function Processing() {
  return (
    <Suspense fallback={<ProcessingFallback />}>
      <ProcessingContent />
    </Suspense>
  );
}

function ProcessingContent() {
  const router = useRouter();
  const search = useSearchParams();
  const setScanResult = useScanSession((s) => s.setScanResult);
  const previewUrl = useScanSession((s) => s.uploadPreviewUrl);
  const uploadFile = useScanSession((s) => s.uploadFile);

  const [activeStep, setActiveStep] = useState(0);

  // Cycle the active step while we wait for the server.
  useEffect(() => {
    const id = setInterval(() => {
      setActiveStep((s) => Math.min(s + 1, STEPS.length - 1));
    }, 900);
    return () => clearInterval(id);
  }, []);

  // Fire the scan request once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!previewUrl) {
        router.replace("/scan");
        return;
      }
      const scenario = search.get("scenario");
      const debugEnabled = resolveClientDebugMode(search);
      const headers: Record<string, string> = {};
      if (scenario) headers["x-mock-scenario"] = scenario;
      const formData = new FormData();
      if (debugEnabled) {
        formData.append("debug", "1");
      }
      if (uploadFile) {
        formData.append("receiptImage", uploadFile, uploadFile.name);
      }

      try {
        const res = await fetch("/api/scan", {
          method: "POST",
          headers,
          body: formData,
        });
        if (!res.ok) {
          const err = (await res.json()) as ApiError;
          if (cancelled) return;
          router.replace(`/error?code=${err.error.code}`);
          return;
        }
        const data = (await res.json()) as ScanResponse;
        if (cancelled) return;
        logScanDebugTrace(data);
        setScanResult(data);
        router.replace("/chat");
      } catch {
        if (cancelled) return;
        router.replace("/error?code=OFFLINE" satisfies `/error?code=${ErrorCode}`);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-cream">
      <ChatHeader subtitle="עובדת על זה..." compact />

      <main
        dir="rtl"
        className="flex flex-1 flex-col items-center justify-center gap-5 px-5 py-6"
      >
        {/* Pulsing avatar with concentric mustard rings */}
        <div className="relative" style={{ width: 72, height: 72 }}>
          <motion.span
            aria-hidden
            className="absolute rounded-full border-2 border-mustard"
            style={{ inset: -8, opacity: 0.4 }}
            animate={{ scale: [1, 1.12, 1], opacity: [0.4, 0.1, 0.4] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.span
            aria-hidden
            className="absolute rounded-full border-[1.5px] border-mustard"
            style={{ inset: -16, opacity: 0.2 }}
            animate={{ scale: [1, 1.18, 1], opacity: [0.2, 0.05, 0.2] }}
            transition={{
              duration: 1.8,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 0.3,
            }}
          />
          <MeitalAvatar size={72} />
        </div>

        <div className="text-center">
          <Kicker color="var(--color-ink-50)">סבלנות</Kicker>
          <h1
            className="mt-1.5 font-display text-[22px] font-extrabold text-ink"
            style={{ letterSpacing: "-0.5px" }}
          >
            רגע, אני בודקת...
          </h1>
          <p className="mt-2 text-[12px] font-medium leading-relaxed text-ink-70">
            בודקת את הקלט מול נתוני המקור
            <br />
            משווה רק התאמות בטוחות, והשאר נשאר פתוח
          </p>
        </div>

        <ol className="mt-1 flex w-[85%] max-w-[280px] flex-col gap-3">
          {STEPS.map((label, i) => {
            const state =
              i < activeStep ? "done" : i === activeStep ? "active" : "pending";
            return (
              <li key={label} className="flex items-center gap-2.5">
                <Indicator state={state} />
                <span
                  className={
                    state === "active"
                      ? "flex-1 text-[13px] font-bold text-ink"
                      : state === "done"
                        ? "flex-1 text-[13px] font-medium text-ink"
                        : "flex-1 text-[13px] font-medium text-ink-50"
                  }
                >
                  {label}
                </span>
                {state === "active" && (
                  <Kicker size={9} color="var(--color-ink-70)">
                    פועלת
                  </Kicker>
                )}
              </li>
            );
          })}
        </ol>

        <Kicker color="var(--color-ink-50)" size={10}>
          ~ 5–20 שניות
        </Kicker>
      </main>
    </div>
  );
}

function resolveClientDebugMode(search: ReturnType<typeof useSearchParams>) {
  const debugParam = search.get("debug");
  if (debugParam === "0" || debugParam === "false") {
    sessionStorage.setItem("meital_debug", "0");
    return false;
  }
  if (debugParam === "1" || debugParam === "true") {
    sessionStorage.setItem("meital_debug", "1");
    return true;
  }

  const stored = sessionStorage.getItem("meital_debug");
  if (stored === "0") return false;
  if (stored === "1") return true;

  sessionStorage.setItem("meital_debug", "1");
  return true;
}

function logScanDebugTrace(data: ScanResponse) {
  const trace = data.debugTrace;
  if (!trace) return;

  console.groupCollapsed("[Meital Debug] Scan Summary");
  console.table([trace.summary]);
  console.groupEnd();

  console.groupCollapsed("[Meital Debug] Scan / Intake Rows");
  console.table(trace.intakeRows);
  console.groupEnd();

  console.groupCollapsed("[Meital Debug] Clean / Normalized Rows");
  console.table(trace.normalizedRows);
  console.groupEnd();

  console.groupCollapsed("[Meital Debug] Barcode Matches");
  console.table(trace.barcodeMatches);
  console.groupEnd();

  console.groupCollapsed("[Meital Debug] Barcode Misses");
  console.table(trace.barcodeMisses);
  console.groupEnd();

  console.groupCollapsed("[Meital Debug] Alias / Runtime Candidates");
  console.info(trace.aliasCandidates.note);
  console.table(trace.aliasCandidates.successful);
  console.table(trace.aliasCandidates.failedTopCandidates);
  console.groupEnd();

  console.groupCollapsed("[Meital Debug] Final Outcome");
  console.table(trace.finalRows.cheaper);
  console.table(trace.finalRows.locatedButNotCheaper);
  console.table(trace.finalRows.unmatched);
  console.groupEnd();
}

function ProcessingFallback() {
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-cream">
      <ChatHeader subtitle="עובדת על זה..." compact />
    </div>
  );
}

function Indicator({ state }: { state: "done" | "active" | "pending" }) {
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center rounded-full border-2"
      style={{
        width: 18,
        height: 18,
        borderColor:
          state === "pending" ? "var(--color-ink-30)" : "var(--color-ink)",
        background:
          state === "done"
            ? "var(--color-ink)"
            : state === "active"
              ? "var(--color-mustard)"
              : "transparent",
      }}
      aria-hidden
    >
      {state === "done" && (
        <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
          <path
            d="M1 4l2.5 2.5L9 1"
            stroke="var(--color-cream)"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </span>
  );
}
