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

  it("sets the scan estimate to 5 to 20 seconds", () => {
    render(<ProcessingPage />);

    expect(screen.getByText("~ 5–20 שניות")).toBeInTheDocument();
    expect(screen.queryByText("~ 5–10 שניות")).not.toBeInTheDocument();
  });
});
