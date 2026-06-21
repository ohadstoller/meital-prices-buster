const HEBREW_SCRIPT = "\\p{Script=Hebrew}";
const SLASH_SEPARATED_HEBREW_OPTION = new RegExp(
  `[${HEBREW_SCRIPT}][^/\\n]*/(?:[^/\\n]*[${HEBREW_SCRIPT}]|$)`,
  "u",
);

export function isCompositeOrOptionReceiptName(
  value: string | null | undefined,
): boolean {
  const normalized = value?.trim() ?? "";
  if (!normalized.includes("/")) return false;
  return SLASH_SEPARATED_HEBREW_OPTION.test(normalized);
}
