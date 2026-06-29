import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ProcessingPage from "../scan/processing/page";
import { useScanSession } from "@/store/scan-session";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
  useSearchParams: () => new URLSearchParams(),
}));

describe("Processing copy", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useScanSession.getState().reset();
    useScanSession.getState().setUploadPreview("mock-preview");
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    useScanSession.getState().reset();
    vi.useRealTimers();
  });

  it("uses customer-facing scan progress copy without implementation details", () => {
    render(<ProcessingPage />);

    expect(screen.getByText("רק רגע")).toBeInTheDocument();
    expect(screen.getByText("רגע, אני בודקת את הקבלה...")).toBeInTheDocument();
    expect(
      screen.getByText(
        "אני קוראת את הפריטים ומשווה למחירים עדכניים. זה לוקח כמה שניות."
      )
    ).toBeInTheDocument();
    expect(screen.getByText("מעלה את הקבלה")).toBeInTheDocument();
    expect(screen.getByText("קוראת את הפריטים")).toBeInTheDocument();
    expect(screen.getByText("משווה מחירים")).toBeInTheDocument();
    expect(screen.getByText("מכינה לך תשובה")).toBeInTheDocument();
    expect(screen.getByText("עובדת על זה")).toBeInTheDocument();
    expect(screen.getByText("בערך 5–20 שניות")).toBeInTheDocument();

    expect(screen.queryByText("סבלנות")).not.toBeInTheDocument();
    expect(screen.queryByText("בודקת את מסלול ה־MVP")).not.toBeInTheDocument();
    expect(screen.queryByText("טוענת נתוני מקור")).not.toBeInTheDocument();
    expect(screen.queryByText("פועלת")).not.toBeInTheDocument();
    expect(screen.queryByText("~ 5–20 שניות")).not.toBeInTheDocument();
  });
});
