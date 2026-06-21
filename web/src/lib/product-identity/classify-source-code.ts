import type { ClassifiedSourceCode } from "./types";

const DIGIT_CODE_WITH_SEPARATORS = /^[0-9\s-]+$/;
const CODE_LIKE_ASCII = /^[A-Za-z0-9_.-]+$/;
const HAS_CODE_SIGNAL = /[A-Za-z0-9]/;
const WEIGHTED_INTERNAL_PREFIX = /^2[0-9]/;

function result(
  input: string | null,
  normalizedCode: string | null,
  rest: Omit<ClassifiedSourceCode, "input" | "normalizedCode">,
): ClassifiedSourceCode {
  return { input, normalizedCode, ...rest };
}

function ean13CheckDigit(firstTwelveDigits: string): number {
  let sum = 0;
  for (let i = 0; i < firstTwelveDigits.length; i++) {
    const digit = Number(firstTwelveDigits[i]);
    sum += digit * (i % 2 === 0 ? 1 : 3);
  }
  return (10 - (sum % 10)) % 10;
}

function hasValidEan13Checksum(code: string): boolean {
  if (!/^[0-9]{13}$/.test(code)) return false;
  return Number(code[12]) === ean13CheckDigit(code.slice(0, 12));
}

function upcaCheckDigit(firstElevenDigits: string): number {
  let sum = 0;
  for (let i = 0; i < firstElevenDigits.length; i++) {
    const digit = Number(firstElevenDigits[i]);
    sum += digit * (i % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10;
}

function hasValidUpcaChecksum(code: string): boolean {
  if (!/^[0-9]{12}$/.test(code)) return false;
  return Number(code[11]) === upcaCheckDigit(code.slice(0, 11));
}

export function classifySourceCode(
  input: string | null | undefined,
): ClassifiedSourceCode {
  const trimmed = input?.trim() ?? "";
  const originalInput = input ?? null;

  if (!trimmed) {
    return result(originalInput, null, {
      barcodeKind: "unknown",
      isWeighted: false,
      isGlobalBarcode: false,
      reason: "empty",
    });
  }

  if (DIGIT_CODE_WITH_SEPARATORS.test(trimmed)) {
    const normalizedCode = trimmed.replace(/[\s-]+/g, "");

    if (!normalizedCode) {
      return result(originalInput, null, {
        barcodeKind: "unknown",
        isWeighted: false,
        isGlobalBarcode: false,
        reason: "not_code_like",
      });
    }

    if (normalizedCode.length === 13) {
      if (!hasValidEan13Checksum(normalizedCode)) {
        return result(originalInput, normalizedCode, {
          barcodeKind: "invalid",
          isWeighted: false,
          isGlobalBarcode: false,
          reason: "invalid_ean13_checksum",
        });
      }

      if (WEIGHTED_INTERNAL_PREFIX.test(normalizedCode)) {
        return result(originalInput, normalizedCode, {
          barcodeKind: "weighted_internal",
          isWeighted: true,
          isGlobalBarcode: false,
          reason: "internal_weighted_prefix",
        });
      }

      return result(originalInput, normalizedCode, {
        barcodeKind: "global_ean13",
        isWeighted: false,
        isGlobalBarcode: true,
        reason: "valid_ean13",
      });
    }

    if (normalizedCode.length === 12 && hasValidUpcaChecksum(normalizedCode)) {
      return result(originalInput, normalizedCode, {
        barcodeKind: "global_upca",
        isWeighted: false,
        isGlobalBarcode: true,
        reason: "valid_upca",
      });
    }

    return result(originalInput, normalizedCode, {
      barcodeKind: "chain_private",
      isWeighted: false,
      isGlobalBarcode: false,
      reason: "numeric_private_source_code",
    });
  }

  if (CODE_LIKE_ASCII.test(trimmed)) {
    if (!HAS_CODE_SIGNAL.test(trimmed)) {
      return result(originalInput, null, {
        barcodeKind: "unknown",
        isWeighted: false,
        isGlobalBarcode: false,
        reason: "not_code_like",
      });
    }

    return result(originalInput, trimmed, {
      barcodeKind: "chain_private",
      isWeighted: false,
      isGlobalBarcode: false,
      reason: "code_like_private_source_code",
    });
  }

  return result(originalInput, trimmed, {
    barcodeKind: "unknown",
    isWeighted: false,
    isGlobalBarcode: false,
    reason: "not_code_like",
  });
}

export function equivalentGlobalSourceCodeVariants(
  input: string | null | undefined,
): string[] {
  const classified = classifySourceCode(input);
  const normalizedCode = classified.normalizedCode;
  if (!normalizedCode || !classified.isGlobalBarcode) return [];

  const variants = [normalizedCode];
  if (classified.barcodeKind === "global_upca") {
    const ean13Variant = `0${normalizedCode}`;
    if (hasValidEan13Checksum(ean13Variant)) variants.push(ean13Variant);
  }

  if (
    classified.barcodeKind === "global_ean13" &&
    normalizedCode.startsWith("0")
  ) {
    const upcaVariant = normalizedCode.slice(1);
    if (hasValidUpcaChecksum(upcaVariant)) variants.push(upcaVariant);
  }

  return [...new Set(variants)];
}
