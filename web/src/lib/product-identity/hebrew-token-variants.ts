import { normalizeProductName } from "./normalize-product-name";

const TOKEN_VARIANTS: Record<string, string[]> = {
  חטיפים: ["חטיפי"],
  חטיפי: ["חטיפים"],
  מןש: ["מועש"],
  מועש: ["מןש"],
};

export function tokenizeProductNameForCandidateScoring(value: string): Set<string> {
  const tokens = normalizeProductName(value)
    .split(/\s+/u)
    .map((token) => token.trim())
    .filter(Boolean);

  return new Set(tokens.flatMap(expandHebrewTokenVariants));
}

function expandHebrewTokenVariants(token: string): string[] {
  return [token, ...(TOKEN_VARIANTS[token] ?? [])];
}
