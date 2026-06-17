"use client";

import { EvidenceProductCard } from "@/components/fin";
import type { MatchedProduct } from "@/types/api";

interface Props {
  product: MatchedProduct;
  /** Sequential evidence number, optional. */
  evidenceNum?: number;
  /** Force the heavy verdict layout (default: auto from hasInsight). */
  showVerdict?: boolean;
  /** One stamp per screen — pass only on the most damning card. */
  stamp?: { text: string; color?: string } | null;
}

export function ProductCard({
  product,
  evidenceNum,
  showVerdict,
  stamp,
}: Props) {
  const pct = product.priceFair
    ? Math.round((product.diff / product.priceFair) * 100)
    : 0;
  const verdict = showVerdict ?? product.hasInsight;

  return (
    <EvidenceProductCard
      name={product.name}
      paid={product.pricePaid.toFixed(2)}
      fair={product.priceFair.toFixed(2)}
      pct={verdict ? pct : undefined}
      showVerdict={verdict && pct > 0}
      evidenceNum={evidenceNum}
      stampText={stamp?.text}
      stampColor={stamp?.color}
      compact={!verdict}
      cheapest={{
        chain: product.cheapestStore || product.cheapestChain,
        city: product.cheapestCity,
      }}
    />
  );
}
