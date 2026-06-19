import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ChatPage from "../chat/page";
import { useScanSession } from "@/store/scan-session";
import type { ScanResponse } from "@/types/api";
import scanHappy from "@/mocks/fixtures/scan-happy.json";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
  }),
}));

const fixture = scanHappy as ScanResponse;

describe("Chat copy", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    HTMLElement.prototype.scrollTo = vi.fn();
    useScanSession.getState().reset();
    useScanSession.getState().setScanResult(fixture);
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    useScanSession.getState().reset();
  });

  it("frames upload results as safe cheaper evidence and keeps the first CTA", () => {
    render(<ChatPage />);

    act(() => {
      vi.advanceTimersByTime(25_000);
    });

    expect(
      screen.getByText(
        "טוב, עברתי על הקבלה שהעלאת. אני מציגה רק שורות שבהן מצאתי ראיה בטוחה למחיר זול יותר."
      )
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "ספרי לי עוד" })).toBeInTheDocument();
    expect(screen.queryByText(/שלום, בדקתי/)).not.toBeInTheDocument();
    expect(screen.queryByText("לגלות הכל")).not.toBeInTheDocument();
  });
});
