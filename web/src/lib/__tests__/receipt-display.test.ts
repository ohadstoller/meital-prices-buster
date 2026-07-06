import { describe, expect, it } from "vitest";
import {
  locatedNotCheaperSentence,
  trueUnmatchedSentence,
} from "../receipt-display";

describe("receipt display copy", () => {
  it("uses simple product language for one unclear receipt item", () => {
    expect(trueUnmatchedSentence(1)).toBe("דבר אחד בקבלה לא היה מספיק ברור.");
  });

  it("uses simple product language for multiple unclear receipt items", () => {
    expect(trueUnmatchedSentence(3)).toBe("כמה דברים בקבלה לא היו מספיק ברורים.");
  });

  it("describes found-but-not-cheaper items without row or matching language", () => {
    expect(locatedNotCheaperSentence(1)).toBe("דבר אחד נמצא, אבל לא היה זול יותר.");
    expect(locatedNotCheaperSentence(3)).toBe("כמה דברים נמצאו, אבל לא היו זולים יותר.");
  });
});
