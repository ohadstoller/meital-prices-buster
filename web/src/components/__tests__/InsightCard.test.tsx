import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { InsightCard } from "../InsightCard";

describe("InsightCard", () => {
  it("renders the category label and body text", () => {
    render(
      <InsightCard
        category="מונופול ייבוא"
        text="למה זה ככה? כי בישראל יש יבואן בלעדי."
      />
    );
    expect(screen.getByText(/מונופול ייבוא/)).toBeInTheDocument();
    expect(
      screen.getByText("למה זה ככה? כי בישראל יש יבואן בלעדי.")
    ).toBeInTheDocument();
  });
});
