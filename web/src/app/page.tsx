"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { MeitalAvatar } from "@/components/MeitalAvatar";
import {
  DayDivider,
  MBubble,
} from "@/components/fin";

export default function Landing() {
  const [howOpen, setHowOpen] = useState(false);

  const clearHowHash = useCallback(() => {
    if (window.location.hash === "#how") {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    }
  }, []);

  const openHow = useCallback(() => {
    setHowOpen(true);
    if (window.location.hash !== "#how") {
      window.history.pushState(null, "", "#how");
    }
  }, []);

  const closeHow = useCallback(() => {
    setHowOpen(false);
    clearHowHash();
  }, [clearHowHash]);

  useEffect(() => {
    const syncHowState = () => {
      setHowOpen(window.location.hash === "#how");
    };

    syncHowState();
    window.addEventListener("hashchange", syncHowState);
    window.addEventListener("popstate", syncHowState);

    return () => {
      window.removeEventListener("hashchange", syncHowState);
      window.removeEventListener("popstate", syncHowState);
    };
  }, []);

  useEffect(() => {
    if (!howOpen) return;

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeHow();
    };

    window.addEventListener("keydown", closeOnEscape);

    return () => {
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [closeHow, howOpen]);

  return (
    <main
      dir="rtl"
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-cream"
    >
      {/* Brand bar */}
      <header className="flex shrink-0 items-center gap-2.5 px-5 pt-3 pb-1.5">
        <MeitalAvatar size={40} />
        <div className="flex-1">
          <div className="font-display text-[14px] font-bold text-ink">מיטל</div>
          <div className="text-[10px] font-medium text-ink-70">
            מכסחת המחירים
          </div>
        </div>
        <button
          type="button"
          aria-haspopup="dialog"
          aria-expanded={howOpen}
          onClick={openHow}
          className="text-[11px] font-medium text-ink-70 transition hover:text-ink"
        >
          איך זה עובד
        </button>
      </header>

      {/* Conversation pad */}
      <section
        className="scroll-hide flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3.5 pt-2 pb-1"
      >
        <DayDivider>היום</DayDivider>

        <Stagger delay={0}>
          <MBubble animate={false}>
            מניינים? נעשה את זה קצר - אני מיטל מכסחת המחירים ואני מנצלת
            את הבינה המלאכותית בשביל שכולנו נשלם פחות בסופר.
          </MBubble>
        </Stagger>

        <Stagger delay={0.28}>
          <MBubble animate={false} className="mt-0.5" style={{ maxWidth: "84%" }}>
            התוצאה תיבנה רק מהקבלה שתעלו עכשיו.
          </MBubble>
        </Stagger>

        <Stagger delay={0.6}>
          <MBubble animate={false} className="mt-0.5" style={{ maxWidth: "84%" }}>
            זה עניין עקרוני אצלי לעזור לחסוך ואשמח גם לעשות את זה לך.
          </MBubble>
        </Stagger>
        <Stagger delay={0.78}>
          <MBubble animate={false} className="mt-0.5" style={{ maxWidth: "84%" }}>
            פשוט צריך להעלות לי את הקבלה ואקח את זה מפה.
          </MBubble>
        </Stagger>
      </section>

      {/* Composer-as-CTA */}
      <div className="shrink-0 px-3.5 pt-2 pb-3.5">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.95, ease: "easeOut" }}
        >
          <Link
            href="/scan"
            aria-label="העלאת קבלה"
            className="group flex items-center gap-2.5 rounded-full bg-ink pr-5 pl-1.5 py-1.5 transition hover:bg-ink-85"
          >
            <span className="flex-1 text-right font-display text-[14px] font-semibold text-cream">
              לשליחת קבלה
            </span>
            <motion.span
              whileHover={{ scale: 1.06, rotate: -4 }}
              whileTap={{ scale: 0.94 }}
              transition={{ type: "spring", stiffness: 400, damping: 18 }}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-mustard text-[18px] text-ink"
              aria-hidden
            >
              📷
            </motion.span>
          </Link>
        </motion.div>
        <p
          className="mt-2 text-center font-mono text-[10px] font-medium text-ink-50"
          style={{ letterSpacing: "0.06em" }}
        >
          אנונימי · ללא הרשמה · 30 שניות
        </p>
      </div>

      {howOpen && <HowItWorksSheet onClose={closeHow} />}
    </main>
  );
}

function HowItWorksSheet({ onClose }: { onClose: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.15 }}
      className="absolute inset-0 z-40 flex items-end bg-ink/45 px-3 pb-3"
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="how-title"
        initial={{ y: 280 }}
        animate={{ y: 0 }}
        transition={{ type: "spring", stiffness: 320, damping: 32 }}
        dir="rtl"
        className="w-full rounded-t-[28px] border-2 border-ink bg-cream px-5 pb-5 pt-3.5 shadow-[0_-8px_24px_rgba(0,0,0,0.18)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-ink-15" aria-hidden />

        <div className="mt-3 flex items-start gap-3">
          <div className="flex-1">
            <div className="text-[10px] font-bold uppercase text-ink-50">
              מיטל מסבירה
            </div>
            <h2
              id="how-title"
              className="mt-1 font-display text-[20px] font-extrabold text-ink"
            >
              איך זה עובד
            </h2>
          </div>
          <button
            type="button"
            aria-label="סגירת הסבר"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-ink text-[18px] font-bold text-ink transition hover:bg-ink hover:text-cream"
          >
            ×
          </button>
        </div>

        <p className="mt-3 text-[15px] font-semibold leading-relaxed text-ink">
          איך זה עובד? מעלים קבלה, ואני עוברת עליה עם בינה מלאכותית שמחוברת
          לנתוני מחירים אמיתיים. אני מחפשת התאמות בטוחות וזולות יותר, ואז
          מראה לך כמה שילמת מעל מה שמצאתי ולמה זה יקר.
        </p>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-full bg-ink px-4 py-3 text-center font-display text-[14px] font-bold text-cream transition hover:bg-ink-85"
        >
          הבנתי
        </button>
        <p className="mt-4 pb-1 text-center text-[11px] leading-5 text-ink-50">
          פותח על־ידי <bdi dir="ltr" className="font-latin">Dash42</bdi>
        </p>
      </motion.div>
    </motion.div>
  );
}

function Stagger({
  children,
  delay,
}: {
  children: React.ReactNode;
  delay: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, delay, ease: "easeOut" }}
      className="flex w-full"
    >
      {children}
    </motion.div>
  );
}
