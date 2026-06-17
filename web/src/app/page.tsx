"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { MeitalAvatar } from "@/components/MeitalAvatar";
import {
  DayDivider,
  Display,
  EvidenceBubble,
  Kicker,
  MBubble,
  MustardHighlight,
  Stamp,
  StruckPrice,
} from "@/components/fin";

export default function Landing() {
  return (
    <main
      dir="rtl"
      className="flex min-h-0 flex-1 flex-col bg-cream"
    >
      {/* Brand bar */}
      <header className="flex shrink-0 items-center gap-2.5 px-5 pt-3 pb-1.5">
        <MeitalAvatar size={32} />
        <div className="flex-1">
          <div className="font-display text-[14px] font-bold text-ink">מיטל</div>
          <div className="text-[10px] font-medium text-ink-70">
            מכסחת המחירים
          </div>
        </div>
        <Link
          href="#how"
          className="text-[11px] font-medium text-ink-70 transition hover:text-ink"
        >
          איך זה עובד
        </Link>
      </header>

      {/* Conversation pad */}
      <section
        className="scroll-hide flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3.5 pt-2 pb-1"
      >
        <DayDivider>היום</DayDivider>

        <Stagger delay={0}>
          <MBubble animate={false}>
            מניינים? נעשה את זה קצר - אני מיטל מכסחת המחירים ואני מנצלת
            את הבינה המלאכותית בשביל שכולנו נשלם פחות בסופר. נגיד...
          </MBubble>
        </Stagger>

        <Stagger delay={0.28}>
          <EvidenceBubble animate={false} className="mt-0.5">
            <Kicker className="mb-1.5">קבלה לדוגמה · שופרסל</Kicker>

            <div className="flex items-baseline justify-between">
              <span className="text-[13px] font-medium text-ink-70">שילמת</span>
              <StruckPrice size={17}>247.80</StruckPrice>
            </div>
            <div className="mt-1.5 flex items-baseline justify-between">
              <span className="text-[13px] font-medium text-ink-70">
                זה יכל בקלות להיות
              </span>
              <Display size={17}>194.20</Display>
            </div>

            <div
              className="mt-2.5 pt-2.5"
              style={{ borderTop: "1.5px solid var(--color-ink)" }}
            >
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1 font-display text-[13px] font-bold text-ink">
                <span>גנבו אותך ב</span>
                <MustardHighlight>
                  <span
                    dir="rtl"
                    className="inline-block text-[24px] font-extrabold leading-none"
                  >
                    54 שקלים
                  </span>
                </MustardHighlight>
              </div>
            </div>
            <p className="mt-2 text-[12px] font-bold text-red">
              זה מרגיז אותי
            </p>

            <div className="pointer-events-none absolute -left-2.5 -top-2.5">
              <Stamp rotate={-10} size={10}>שוד יום</Stamp>
            </div>
          </EvidenceBubble>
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
    </main>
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
