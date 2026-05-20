import Image from "next/image";
import { cn } from "@/lib/utils";

interface Props {
  size?: number;
  /** 2px ink ring — use on cream backgrounds, turn off on dark contexts. */
  border?: boolean;
  className?: string;
}

/**
 * Meital's illustrated avatar (from /public/meital-avatar.svg). A mustard
 * disc sits behind so the character pops on cream surfaces.
 */
export function MeitalAvatar({ size = 32, border = true, className }: Props) {
  return (
    <div
      className={cn(
        "shrink-0 overflow-hidden rounded-full bg-mustard leading-none",
        border && "border-2 border-ink",
        className
      )}
      style={{ width: size, height: size }}
      aria-hidden
    >
      <Image
        src="/meital-avatar.svg"
        width={size}
        height={size}
        alt="מיטל"
        priority
        unoptimized
        className="block h-full w-full"
      />
    </div>
  );
}
