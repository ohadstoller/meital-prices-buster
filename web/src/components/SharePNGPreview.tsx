"use client";

import { MeitalAvatar } from "@/components/MeitalAvatar";
import { Display, Kicker, MustardHighlight } from "@/components/fin";
import { SHARE_DOMAIN, SHARE_URL } from "@/lib/share-branding";

interface Props {
  small?: boolean;
  storeName?: string;
  amount?: number;
  pct?: number;
  offenders?: Array<{ name: string; diff: number }>;
}

/**
 * Embedded PNG preview — used both inside chat (Meital sends an attachment)
 * and inside the share bottom-sheet. The "real" PNG render is generated
 * server-side; this is the in-app illustration.
 */
export function SharePNGPreview({
  small = true,
  storeName = "שופרסל",
  amount = 53.6,
  pct = 21.6,
  offenders = [],
}: Props) {
  return (
    <div
      dir="rtl"
      className="relative flex aspect-[4/5] flex-col gap-1.5 overflow-hidden bg-cream"
      style={{
        border: "2px solid var(--color-ink)",
        borderRadius: 8,
        padding: small ? 12 : 20,
      }}
    >
      {/* Brand row */}
      <div className="flex items-center gap-1.5">
        <MeitalAvatar size={small ? 22 : 28} border={false} />
        <div
          className="font-display font-bold text-ink"
          style={{ fontSize: small ? 11 : 14 }}
        >
          מיטל מכסחת המחירים
        </div>
      </div>

      <Kicker size={small ? 8 : 10}>
        סרקתי קבלה מ־
        <span className="font-bold text-ink">{storeName}</span>
      </Kicker>

      {/* Big number */}
      <div
        className="relative text-center"
        style={{
          border: "1.5px solid var(--color-ink)",
          padding: small ? "10px 8px" : "18px 12px",
        }}
      >
        <Kicker size={small ? 8 : 10}>גנבו ממני</Kicker>
        <div className="mt-1">
          <MustardHighlight>
            <Display size={small ? 28 : 48}>₪{amount.toFixed(2)}</Display>
          </MustardHighlight>
        </div>
        <div
          className="mt-1 font-medium text-ink-70"
          style={{ fontSize: small ? 9 : 12 }}
        >
          <span className="num">{pct.toFixed(1)}%</span> מעל הראיה הזולה שמצאתי
        </div>

      </div>

      {/* Offenders */}
      {offenders.length > 0 && (
        <div className="mt-1 flex flex-col gap-1">
          {offenders.slice(0, 3).map((p) => (
            <div
              key={p.name}
              className="flex items-baseline justify-between font-medium text-ink"
              style={{ fontSize: small ? 9 : 12 }}
            >
              <span>{p.name}</span>
              <Display size={small ? 9 : 12} color="var(--color-red)">
                +₪{p.diff.toFixed(2)}
              </Display>
            </div>
          ))}
        </div>
      )}

      <div className="flex-1" />

      <div
        className="border-t border-ink pt-1.5 text-center font-mono font-semibold text-ink"
        style={{ fontSize: small ? 8 : 11, letterSpacing: "0.08em" }}
      >
        <span>לבדיקת קבלה → </span>
        <a
          href={SHARE_URL}
          target="_blank"
          rel="noreferrer"
          dir="ltr"
          className="underline decoration-ink/35 underline-offset-2"
        >
          {SHARE_DOMAIN}
        </a>
      </div>
    </div>
  );
}
