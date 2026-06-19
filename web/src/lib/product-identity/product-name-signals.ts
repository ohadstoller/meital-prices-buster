import { normalizeProductName } from "./normalize-product-name";

export type ProductQuantityBaseUnit = "גרם" | "מל";

export type ProductNameSignalBlocker =
  | "pack_count_conflict"
  | "percent_conflict"
  | "quantity_unit_conflict"
  | "quantity_value_conflict";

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

export function extractProductNameSignals(rawName: string): ProductNameSignals {
  const normalizedName = normalizeProductName(rawName);

  return {
    rawName,
    normalizedName,
    tokens: tokenizeNormalizedName(normalizedName),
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

  return {
    blockers,
    percentCompatible: !blockers.includes("percent_conflict"),
    packageCompatible:
      !blockers.includes("quantity_unit_conflict") &&
      !blockers.includes("quantity_value_conflict") &&
      !blockers.includes("pack_count_conflict"),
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

function extractQuantitySignal(normalizedName: string): ProductQuantitySignal {
  const match = normalizedName.match(QUANTITY_REGEX);
  if (!match) return emptyQuantitySignal();

  return buildQuantitySignal(Number(match[1]), match[2]);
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
