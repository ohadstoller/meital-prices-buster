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
  const hasUnitComparison =
    typeof product.receiptQuantity === "number" &&
    product.receiptQuantity > 1 &&
    typeof product.receiptUnitPrice === "number" &&
    typeof product.fairUnitPrice === "number";
  const paidDisplay = hasUnitComparison
    ? product.receiptUnitPrice ?? product.pricePaid
    : product.pricePaid;
  const fairDisplay = hasUnitComparison
    ? product.fairUnitPrice ?? product.priceFair
    : product.priceFair;
  const pct = product.priceFair
    ? Math.round((product.diff / product.priceFair) * 100)
    : 0;
  const verdict = showVerdict ?? product.hasInsight;

  return (
    <EvidenceProductCard
      name={product.name}
      paid={paidDisplay.toFixed(2)}
      fair={fairDisplay.toFixed(2)}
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
      matchEvidence={product.matchEvidence?.label ?? null}
      priceNote={
        hasUnitComparison
          ? `${product.receiptQuantity} יחידות`
          : null
      }
      savingsNote={
        hasUnitComparison && product.diff > 0
          ? `חיסכון כולל ₪${product.diff.toFixed(2)}`
          : null
      }
    />
  );
}
