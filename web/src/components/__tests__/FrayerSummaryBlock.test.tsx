import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { FrayerSummaryBlock } from "../FrayerSummaryBlock";

describe("FrayerSummaryBlock", () => {
  it("calls the final offender list scandals instead of crimes", () => {
    render(
      <FrayerSummaryBlock
        frayerTax={53.6}
        annualProjection={2787}
        topOutliers={[
          { id: "p1", name: "קוטג׳ תנובה 250ג׳", diff: 2.4 },
          { id: "p2", name: "קורנפלקס תלמה 750ג׳", diff: 7.7 },
        ]}
      />
    );

    expect(screen.getByText("5 השערוריות")).toBeInTheDocument();
    expect(screen.queryByText("5 הפשעים")).not.toBeInTheDocument();
  });
});
