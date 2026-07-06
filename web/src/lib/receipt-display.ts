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
    ? "דבר אחד נמצא, אבל לא היה זול יותר."
    : "כמה דברים נמצאו, אבל לא היו זולים יותר.";
}

export function trueUnmatchedSentence(count: number) {
  if (count <= 0) return "";
  return count === 1
    ? "דבר אחד בקבלה לא היה מספיק ברור."
    : "כמה דברים בקבלה לא היו מספיק ברורים.";
}
