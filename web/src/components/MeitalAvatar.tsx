import Image from "next/image";
import { cn } from "@/lib/utils";

interface Props {
  size?: number;
  /** 2px ink ring — use on cream backgrounds, turn off on dark contexts. */
  border?: boolean;
  className?: string;
}

/**
 * Meital's avatar uses tiny WebP sources sized for the compact chat UI.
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
      <picture className="block h-full w-full">
        <source
          type="image/webp"
          srcSet="/meital-avatar-96.webp 96w, /meital-avatar-192.webp 192w"
          sizes={`${size}px`}
        />
        <Image
          src="/meital-avatar-96.webp"
          width={size}
          height={size}
          alt="מיטל"
          unoptimized
          className="block h-full w-full object-cover"
        />
      </picture>
    </div>
  );
}
