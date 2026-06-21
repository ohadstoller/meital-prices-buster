import { normalizeProductName } from "./normalize-product-name";

export type ProductQuantityBaseUnit = "גרם" | "מל";

export type ProductNameSignalBlocker =
  | "category_conflict"
  | "pack_count_conflict"
  | "percent_conflict"
  | "quantity_unit_conflict"
  | "quantity_value_conflict"
  | "variant_token_conflict";

export interface ProductQuantitySignal {
  value: number | null;
  unit: string | null;
  baseValue: number | null;
  baseUnit: ProductQuantityBaseUnit | null;
}

export interface ProductPackageSignals {
  quantity: ProductQuantitySignal;
  packCount: number | null;
}

export interface ProductNameSignals {
  rawName: string;
  normalizedName: string;
  tokens: string[];
  knownBrandTokens: string[];
  productFamilyCategory: string | null;
  percents: number[];
  package: ProductPackageSignals;
}

export interface ProductNameSignalComparison {
  blockers: ProductNameSignalBlocker[];
  percentCompatible: boolean;
  packageCompatible: boolean;
}

const NUMBER = "(\\d+(?:\\.\\d+)?)";
const QUANTITY_REGEX = new RegExp(
  `${NUMBER}\\s*(גרם|גרמים|ג|קג|קילו|קילוגרם|ליטר|ליטרים|ל|מל|מיליליטר|מיליליטרים)(?=$|\\s)`,
  "u",
);
const PACK_COUNT_REGEX = /(\d+)\s*(יחידות|יחידה|יח|מארז|pack|packs)(?=$|\s)/u;
const KNOWN_BRAND_ALIASES: Array<{ canonical: string; aliases: string[] }> = [
  { canonical: "אקול", aliases: ["אקול", "אקולר"] },
  { canonical: "אסם", aliases: ["אסם", "אוסם"] },
  { canonical: "עלית", aliases: ["עלית"] },
  { canonical: "קינדר", aliases: ["קינדר"] },
  { canonical: "לינדט", aliases: ["לינדט"] },
  { canonical: "ליפטון", aliases: ["ליפטון"] },
  { canonical: "פרסיל", aliases: ["פרסיל"] },
  { canonical: "סוגת", aliases: ["סוגת"] },
  { canonical: "שופרסל", aliases: ["שופרסל"] },
  { canonical: "תנובה", aliases: ["תנובה"] },
  { canonical: "טרה", aliases: ["טרה"] },
];
const PRODUCT_VARIANT_TOKENS = new Set([
  "בייבי",
  "בהיר",
  "בטעם",
  "חריף",
  "טבעי",
  "לבן",
  "לימון",
  "מלאה",
  "מנטה",
  "מנופה",
  "מריר",
  "ענבים",
  "סנסיטיב",
  "סיבים",
  "עדין",
  "קולור",
  "קרמל",
  "רימונים",
  "תפוח",
  "תפוזים",
]);

export function extractProductNameSignals(rawName: string): ProductNameSignals {
  const normalizedName = normalizeProductName(rawName);

  return {
    rawName,
    normalizedName,
    tokens: tokenizeNormalizedName(normalizedName),
    knownBrandTokens: extractKnownProductBrandTokens(normalizedName),
    productFamilyCategory: inferProductFamilyCategory(normalizedName),
    percents: extractPercents(normalizedName),
    package: {
      quantity: extractQuantitySignal(normalizedName),
      packCount: extractPackCount(normalizedName),
    },
  };
}

export function compareProductNameSignals(
  left: ProductNameSignals,
  right: ProductNameSignals,
): ProductNameSignalComparison {
  const blockers: ProductNameSignalBlocker[] = [];

  if (
    left.productFamilyCategory &&
    right.productFamilyCategory &&
    left.productFamilyCategory !== right.productFamilyCategory
  ) {
    blockers.push("category_conflict");
  }

  if (
    left.percents.length > 0 &&
    right.percents.length > 0 &&
    !sameNumberSet(left.percents, right.percents)
  ) {
    blockers.push("percent_conflict");
  }

  const leftQuantity = left.package.quantity;
  const rightQuantity = right.package.quantity;
  if (
    leftQuantity.baseUnit &&
    rightQuantity.baseUnit &&
    leftQuantity.baseUnit !== rightQuantity.baseUnit
  ) {
    blockers.push("quantity_unit_conflict");
  }
  if (
    leftQuantity.baseValue !== null &&
    rightQuantity.baseValue !== null &&
    !numbersEqual(leftQuantity.baseValue, rightQuantity.baseValue)
  ) {
    blockers.push("quantity_value_conflict");
  }
  if (
    left.package.packCount !== null &&
    right.package.packCount !== null &&
    left.package.packCount !== right.package.packCount
  ) {
    blockers.push("pack_count_conflict");
  }
  if (oneSidedVariantTokens(left.tokens, right.tokens).length > 0) {
    blockers.push("variant_token_conflict");
  }

  return {
    blockers,
    percentCompatible: !blockers.includes("percent_conflict"),
    packageCompatible:
      !blockers.includes("quantity_unit_conflict") &&
      !blockers.includes("quantity_value_conflict") &&
      !blockers.includes("pack_count_conflict") &&
      !blockers.includes("variant_token_conflict"),
  };
}

export function normalizeProductQuantityUnit(
  rawUnit: string | null | undefined,
): string | null {
  if (!rawUnit) return null;

  const unit = normalizeProductName(rawUnit);
  if (["גרם", "גרמים", "ג", "g", "gr"].includes(unit)) return "גרם";
  if (["קג", "קילו", "קילוגרם", "קילוגרמים", "kg"].includes(unit)) {
    return "קג";
  }
  if (["ליטר", "ליטרים", "ל", "l"].includes(unit)) return "ליטר";
  if (
    ["מל", "מיליליטר", "מיליליטרים", 'מ"ל', "ml"].includes(unit)
  ) {
    return "מל";
  }
  return unit || null;
}

export function buildQuantitySignal(
  value: number | null | undefined,
  unit: string | null | undefined,
): ProductQuantitySignal {
  const normalizedUnit = normalizeProductQuantityUnit(unit);
  const normalizedValue =
    typeof value === "number" && Number.isFinite(value) ? value : null;
  const base = toBaseQuantity(normalizedValue, normalizedUnit);

  return {
    value: normalizedValue,
    unit: normalizedUnit,
    baseValue: base.baseValue,
    baseUnit: base.baseUnit,
  };
}

export function tokenizeNormalizedName(normalizedName: string): string[] {
  return normalizedName.split(/\s+/u).filter(Boolean);
}

export function extractKnownProductBrandTokens(rawName: string): string[] {
  const normalizedName = normalizeProductName(rawName);
  const tokens = new Set(tokenizeNormalizedName(normalizedName));
  const brands = new Set<string>();

  for (const { aliases, canonical } of KNOWN_BRAND_ALIASES) {
    if (aliases.some((alias) => aliasMatchesTokens(alias, tokens))) {
      brands.add(canonical);
    }
  }

  return Array.from(brands).sort();
}

export function inferProductFamilyCategory(rawName: string): string | null {
  const normalizedName = normalizeProductName(rawName);
  const tokens = new Set(tokenizeNormalizedName(normalizedName));
  const hasAny = (values: string[]) => values.some((value) => tokens.has(value));
  const hasAll = (values: string[]) => values.every((value) => tokens.has(value));

  if (hasAny(["הצומח", "צומח", "צמחוני", "טבעוני"])) return "plant_based";
  if (hasAny(["טורטיה", "טורטיות"])) return "bakery_wrap";
  if (hasAny(["שניצל", "שניצלים"])) return "meat";
  if (hasAll(["נוזל", "כלים"])) return "cleaning";
  if (hasAny(["כביסה"]) && hasAny(["גל", "ג'ל", "ג׳ל"])) {
    return "cleaning";
  }
  if (hasAny(["חמאה"])) return "dairy_chilled";
  if (hasAny(["חלה", "חלת"])) return "bakery_bread";
  if (hasAny(["קפה"])) return "coffee";
  if (hasAny(["פול", "פולי", "סויה"])) return "legumes";
  if (hasAny(["שעועית"])) return "pantry";
  if (hasAny(["חטיפים", "חטיפי"])) return "snacks";
  if (hasAny(["פתיתים"])) return "ptitim";
  if (hasAny(["פסטה"])) return "pasta";
  if (hasAny(["זרעי", "זרעים"])) return "pantry";
  if (hasAll(["נייר", "טואלט"])) return "paper";
  if (hasAny(["מטלית", "מטליות"])) return "cleaning";
  if (hasAny(["מחבת", "תרווד"])) return "cookware";
  if (hasAny(["אסטוניש"])) return "cleaning";
  if (hasAny(["פרגיות", "כנפיים", "כרעיים", "שוקיים"])) return "meat";
  if (hasAny(["אורגנו", "בזיליקום", "זעתר"])) return "spices_herbs";

  return null;
}

export function oneSidedVariantTokens(
  leftTokens: Iterable<string>,
  rightTokens: Iterable<string>,
): string[] {
  const leftTokenSet = new Set(leftTokens);
  const rightTokenSet = new Set(rightTokens);
  const variants = new Set<string>();

  for (const token of leftTokenSet) {
    if (PRODUCT_VARIANT_TOKENS.has(token) && !rightTokenSet.has(token)) {
      variants.add(token);
    }
  }
  for (const token of rightTokenSet) {
    if (PRODUCT_VARIANT_TOKENS.has(token) && !leftTokenSet.has(token)) {
      variants.add(token);
    }
  }

  return Array.from(variants).sort();
}

function extractQuantitySignal(normalizedName: string): ProductQuantitySignal {
  const match = normalizedName.match(QUANTITY_REGEX);
  if (!match) return emptyQuantitySignal();

  return buildQuantitySignal(Number(match[1]), match[2]);
}

function aliasMatchesTokens(alias: string, tokens: Set<string>): boolean {
  const aliasTokens = tokenizeNormalizedName(normalizeProductName(alias));
  return aliasTokens.length > 0 && aliasTokens.every((token) => tokens.has(token));
}

function extractPackCount(normalizedName: string): number | null {
  const match = normalizedName.match(PACK_COUNT_REGEX);
  if (!match) return null;

  const value = Number(match[1]);
  return Number.isFinite(value) ? value : null;
}

function extractPercents(normalizedName: string): number[] {
  return uniqueNumbers(
    Array.from(
      normalizedName.matchAll(/(\d+(?:\.\d+)?)%/gu),
      (match) => Number(match[1]),
    ),
  );
}

function toBaseQuantity(
  value: number | null,
  unit: string | null,
): Pick<ProductQuantitySignal, "baseUnit" | "baseValue"> {
  if (value === null || !unit) return { baseUnit: null, baseValue: null };
  if (unit === "גרם") return { baseUnit: "גרם", baseValue: value };
  if (unit === "קג") return { baseUnit: "גרם", baseValue: value * 1000 };
  if (unit === "מל") return { baseUnit: "מל", baseValue: value };
  if (unit === "ליטר") return { baseUnit: "מל", baseValue: value * 1000 };
  return { baseUnit: null, baseValue: null };
}

function emptyQuantitySignal(): ProductQuantitySignal {
  return {
    value: null,
    unit: null,
    baseValue: null,
    baseUnit: null,
  };
}

function uniqueNumbers(values: number[]): number[] {
  return Array.from(new Set(values.filter((value) => Number.isFinite(value)))).sort(
    (left, right) => left - right,
  );
}

function sameNumberSet(left: number[], right: number[]): boolean {
  if (left.length !== right.length) return false;
  return left.every((value, index) => numbersEqual(value, right[index]));
}

function numbersEqual(left: number, right: number): boolean {
  return Math.abs(left - right) < 0.001;
}
