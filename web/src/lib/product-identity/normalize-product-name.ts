const HEBREW_SINGLE_QUOTES = /[\u05F3\u2018\u2019\u201A\u201B\u2032`´]/g;
const HEBREW_DOUBLE_QUOTES = /[\u05F4\u201C\u201D\u201E\u201F\u2033]/g;
const DASHES_AND_UNDERSCORES = /[\u2010-\u2015_-]+/g;
const SEPARATOR_PUNCTUATION = /[()[\]{};:!?/\\|,+]+/g;
const TOKEN_END = "(?=$|\\s|[^\\p{L}\\p{N}])";
const NUMBER = "(\\d+(?:\\.\\d+)?)";
const ML_UNIT = new RegExp(
  `${NUMBER}\\s*(?:מ\\s*["']?\\s*ל|מל|מיליליטרים?|ml)${TOKEN_END}`,
  "giu",
);
const GRAM_UNIT = new RegExp(
  `${NUMBER}\\s*(?:גרם|גרמים|גר|ג\\s*'?|gr|g)${TOKEN_END}`,
  "giu",
);
const KG_UNIT = new RegExp(
  `${NUMBER}\\s*(?:ק\\s*["']?\\s*ג|קג|קילו(?:גרם)?(?:ים)?|kg)${TOKEN_END}`,
  "giu",
);
const LITER_UNIT = new RegExp(
  `${NUMBER}\\s*(?:ליטרים?|ל|l)${TOKEN_END}`,
  "giu",
);
const LEADING_DEAL_LABEL =
  /^\s*(?:מבצע(?:ים)?\s*[:.-]?|מוע\s*\d+\s*ב\s*\d+)\s*/u;
const LEADING_PERSONAL_COUPON_LABEL =
  /^\s*קופ\s*\.?\s*אישי(?:ת)?(?:\s*הנחה)?(?:\s*\d+\s*ב)?\s*/u;
const LAUNDRY_ABBREVIATION = /(^|\s)כב\.\s*/gu;
const HEBREW_LETTER_NUMBER_BOUNDARY = /([\u0590-\u05FF])(?=\d)/g;
const NUMBER_HEBREW_LETTER_BOUNDARY = /(\d)(?=[\u0590-\u05FF])/g;
const TRAILING_RECEIPT_MULTIPLIER = /\s+\d+(?:\.\d+)?\s*\*$/u;
const COMPRESSED_BAG_COUNT = /(\d+)\s*ש(?=$|\s)/gu;
const TRAILING_ORPHAN_FINAL_LETTER = /\s+[םןץףך](?=$)/u;

function normalizeDecimalComma(value: string): string {
  return value.replace(/(\d),(?=\d)/g, "$1.");
}

function normalizeUnits(value: string): string {
  return value
    .replace(ML_UNIT, "$1 מל")
    .replace(GRAM_UNIT, "$1 גרם")
    .replace(KG_UNIT, "$1 קג")
    .replace(LITER_UNIT, "$1 ליטר");
}

function normalizeLoosePeriods(value: string): string {
  return value.replace(/(\D)\./g, "$1 ").replace(/\.(\D)/g, " $1");
}

export function normalizeProductName(input: string): string {
  const normalized = normalizeUnits(
    normalizeDecimalComma(input.normalize("NFKC").toLowerCase())
      .replace(LEADING_DEAL_LABEL, "")
      .replace(LEADING_PERSONAL_COUPON_LABEL, "")
      .replace(TRAILING_RECEIPT_MULTIPLIER, "")
      .replace(HEBREW_SINGLE_QUOTES, "'")
      .replace(HEBREW_DOUBLE_QUOTES, '"')
      .replace(LAUNDRY_ABBREVIATION, "$1כביסה ")
      .replace(/(\d+(?:\.\d+)?)\s*(?:אחוזים|אחוז|%)/g, "$1%")
      .replace(/([\u0590-\u05FF])['"]/g, "$1")
      .replace(HEBREW_LETTER_NUMBER_BOUNDARY, "$1 ")
      .replace(NUMBER_HEBREW_LETTER_BOUNDARY, "$1 ")
      .replace(COMPRESSED_BAG_COUNT, "$1 שקיות")
      .replace(TRAILING_RECEIPT_MULTIPLIER, "")
      .replace(DASHES_AND_UNDERSCORES, " ")
      .replace(SEPARATOR_PUNCTUATION, " "),
  )
    .replace(/(["'])/g, " ")
    .replace(/%+/g, "%")
    .replace(/(\d+)\s+%/g, "$1%")
    .replace(/\s+/g, " ")
    .replace(TRAILING_ORPHAN_FINAL_LETTER, "")
    .trim();

  return normalizeLoosePeriods(normalized)
    .replace(/\s+/g, " ")
    .trim();
}
