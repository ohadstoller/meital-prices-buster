import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SharePage from "../share/page";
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

describe("SharePage image sharing", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let shareMock: ReturnType<typeof vi.fn>;
  let canShareMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    HTMLElement.prototype.scrollTo = vi.fn();
    useScanSession.getState().reset();
    useScanSession.getState().setScanResult(fixture);

    fetchMock = vi.fn().mockResolvedValue(
      new Response("server-ascii-template", {
        status: 200,
        headers: { "content-type": "image/png" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn(() => "blob:share-card"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: vi.fn(),
    });

    const canvasContext = {
      beginPath: vi.fn(),
      arc: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      fillRect: vi.fn(),
      fillText: vi.fn(),
      lineTo: vi.fn(),
      measureText: vi.fn((text: string) => ({ width: text.length * 10 })),
      moveTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      rect: vi.fn(),
      restore: vi.fn(),
      save: vi.fn(),
      stroke: vi.fn(),
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      canvasContext as unknown as CanvasRenderingContext2D,
    );
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((callback) => {
      callback(new Blob(["client-hebrew-card"], { type: "image/png" }));
    });

    shareMock = vi.fn().mockResolvedValue(undefined);
    canShareMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: shareMock,
    });
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: canShareMock,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    useScanSession.getState().reset();
  });

  it("shares the generated Hebrew card image file instead of the server template text", async () => {
    render(<SharePage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "וואטסאפ ←" })).toBeEnabled();
    });

    expect(fetchMock).not.toHaveBeenCalledWith(
      "/api/share",
      expect.objectContaining({ method: "POST" }),
    );

    fireEvent.click(screen.getByRole("button", { name: "וואטסאפ ←" }));
    fireEvent.click(screen.getByRole("button", { name: "וואטסאפ" }));

    await waitFor(() => {
      expect(shareMock).toHaveBeenCalledOnce();
    });

    const payload = shareMock.mock.calls[0]?.[0] as ShareData;
    expect(payload.text).toBeUndefined();
    expect(payload.files).toHaveLength(1);
    expect(payload.files?.[0]).toMatchObject({
      name: "meital-receipt-check.png",
      type: "image/png",
    });
    expect(canShareMock).toHaveBeenCalledWith({
      files: [expect.any(File)],
    });
  });
});
