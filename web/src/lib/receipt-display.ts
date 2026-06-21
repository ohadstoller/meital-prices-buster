export interface ReasonedReceiptLine {
  reason: string;
}

export function countLocatedNotCheaperRows(lines: ReasonedReceiptLine[]) {
  return lines.filter((line) => isLocatedNotCheaperReason(line.reason)).length;
}

export function isLocatedNotCheaperReason(reason: string) {
  return reason.startsWith("matched_") && reason.endsWith("_not_cheaper");
}

export function formatReceiptRows(count: number) {
  return count === 1 ? "שורה אחת" : `${count} שורות`;
}

export function locatedNotCheaperSentence(count: number) {
  if (count <= 0) return "";
  return count === 1
    ? "שורה אחת זוהתה, אבל לא היתה זולה יותר."
    : `${count} שורות זוהו, אבל לא היו זולות יותר.`;
}

export function trueUnmatchedSentence(count: number) {
  if (count <= 0) return "";
  return count === 1
    ? "שורה אחת נשארה בלי התאמה בטוחה."
    : `${count} שורות נשארו בלי התאמה בטוחה.`;
}
