import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { FrayerSummaryBlock } from "../FrayerSummaryBlock";

describe("FrayerSummaryBlock", () => {
  it("keeps the final summary focused on current receipt costs", () => {
    render(
      <FrayerSummaryBlock
        frayerTax={53.6}
        topOutliers={[
          { id: "p1", name: "קוטג׳ תנובה 250ג׳", diff: 2.4 },
          { id: "p2", name: "קורנפלקס תלמה 750ג׳", diff: 7.7 },
        ]}
      />
    );

    expect(screen.getByText("בקבלה הזו לבד")).toBeInTheDocument();
    expect(screen.getByText("+₪53.60")).toBeInTheDocument();
    expect(screen.getByText("איפה שילמת יותר")).toBeInTheDocument();
    expect(screen.getByText("בקבלה הזו")).toBeInTheDocument();
    expect(screen.queryByText("5 השערוריות")).not.toBeInTheDocument();
    expect(screen.queryByText("תחזית שנתית")).not.toBeInTheDocument();
    expect(screen.queryByText("בכל שנה")).not.toBeInTheDocument();
    expect(screen.queryByText("בשנה")).not.toBeInTheDocument();
  });
});
