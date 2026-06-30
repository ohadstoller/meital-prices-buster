import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { SharePNGPreview } from "../SharePNGPreview";

describe("SharePNGPreview", () => {
  it("does not render the removed post-upload stamp copy", () => {
    render(<SharePNGPreview storeName="שופרסל" amount={53.6} pct={21.6} />);

    expect(screen.getByText("גנבו ממני")).toBeInTheDocument();
    expect(screen.getByText(/מעל הראיה הזולה שמצאתי/)).toBeInTheDocument();
    expect(screen.getByText(/fuckda\.store/)).toBeInTheDocument();
    expect(screen.queryByText(/meital\.app/)).not.toBeInTheDocument();
    expect(screen.queryByText(/יותר ממה שצריך/)).not.toBeInTheDocument();
    expect(screen.queryByText("שוד יום")).not.toBeInTheDocument();
    expect(screen.queryByText(/מס הפראייר/)).not.toBeInTheDocument();
  });
});
