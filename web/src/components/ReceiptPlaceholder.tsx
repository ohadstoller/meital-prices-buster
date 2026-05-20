/**
 * Decorative SVG-ish placeholder for the receipt — used in the landing hero
 * and the upload preview when no real photo is selected.
 */
interface Props {
  small?: boolean;
}

export function ReceiptPlaceholder({ small = false }: Props) {
  const h = small ? 80 : 200;
  const w = small ? 60 : 130;
  const lines = small ? 4 : 8;
  return (
    <div
      style={{ width: w, height: h }}
      className="flex flex-col gap-1 rounded-sm border border-ink-30 bg-paper p-1.5 shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
      aria-hidden
    >
      <div
        className="rounded-sm bg-ink-70"
        style={{ height: small ? 4 : 8, width: "70%" }}
      />
      <div className="my-0.5 h-px bg-ink-15" />
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="flex gap-1">
          <div
            className="flex-1 rounded-sm bg-ink-30"
            style={{ height: small ? 2 : 4 }}
          />
          <div
            className="rounded-sm bg-ink-50"
            style={{ height: small ? 2 : 4, width: small ? 8 : 16 }}
          />
        </div>
      ))}
      {!small && (
        <>
          <div className="my-0.5 h-px bg-ink-15" />
          <div
            className="self-end rounded-sm bg-ink"
            style={{ height: 6, width: "50%" }}
          />
        </>
      )}
    </div>
  );
}
