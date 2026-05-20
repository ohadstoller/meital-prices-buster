import { Kicker } from "@/components/fin";

interface Props {
  page: number;
  total: number;
}

/** Centered pill used between page reveals: "עמוד 2 / 6" + dot row. */
export function PageIndicator({ page, total }: Props) {
  return (
    <div className="my-1 flex justify-center" dir="rtl">
      <div className="flex items-center gap-1.5 rounded-full bg-cream-deep px-2.5 py-1">
        <Kicker size={9} color="var(--color-ink-70)">
          עמוד {page} / {total}
        </Kicker>
        <span className="flex gap-1">
          {Array.from({ length: total }).map((_, i) => (
            <span
              key={i}
              className="block h-1.5 w-1.5 rounded-full"
              style={{
                background: i < page ? "var(--color-ink)" : "var(--color-ink-30)",
              }}
            />
          ))}
        </span>
      </div>
    </div>
  );
}
