import { normalizeProductName } from "./normalize-product-name";

const TOKEN_VARIANTS: Record<string, string[]> = {
  חטיפים: ["חטיפי"],
  חטיפי: ["חטיפים"],
  מןש: ["מועש"],
  מועש: ["מןש"],
  פרימ: ["פרימיום"],
  פרימיום: ["פרימ"],
};

const CANDIDATE_SCORING_STOP_TOKENS = new Set(["ימ"]);

export function tokenizeProductNameForCandidateScoring(value: string): Set<string> {
  const tokens = normalizeProductName(value)
    .split(/\s+/u)
    .map((token) => token.trim())
    .filter((token) => token && !CANDIDATE_SCORING_STOP_TOKENS.has(token));

  return new Set(tokens.flatMap(expandHebrewTokenVariants));
}

function expandHebrewTokenVariants(token: string): string[] {
  return [token, ...(TOKEN_VARIANTS[token] ?? [])];
}
