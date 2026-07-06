import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SharePage from "../share/page";
import { useScanSession } from "@/store/scan-session";
import type { ScanResponse } from "@/types/api";
import scanHappy from "@/mocks/fixtures/scan-happy.json";

const routerMock = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
}));

const fixture = scanHappy as ScanResponse;
const expectedShareCaption =
  "הכשלון של הממשלה עלה לי ₪53.60 עכשיו בסופר. זמן לבדוק כמה זה עלה לך. ובעיקר למה.";

describe("SharePage image sharing", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  let shareMock: ReturnType<typeof vi.fn>;
  let canShareMock: ReturnType<typeof vi.fn>;
  let clipboardWriteTextMock: ReturnType<typeof vi.fn>;
  let canvasContext: {
    beginPath: ReturnType<typeof vi.fn>;
    arc: ReturnType<typeof vi.fn>;
    clip: ReturnType<typeof vi.fn>;
    closePath: ReturnType<typeof vi.fn>;
    drawImage: ReturnType<typeof vi.fn>;
    fill: ReturnType<typeof vi.fn>;
    fillRect: ReturnType<typeof vi.fn>;
    fillText: ReturnType<typeof vi.fn>;
    lineTo: ReturnType<typeof vi.fn>;
    measureText: ReturnType<typeof vi.fn>;
    moveTo: ReturnType<typeof vi.fn>;
    quadraticCurveTo: ReturnType<typeof vi.fn>;
    rect: ReturnType<typeof vi.fn>;
    restore: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    stroke: ReturnType<typeof vi.fn>;
  };
  const loadedImages: Array<{ src: string }> = [];

  beforeEach(() => {
    HTMLElement.prototype.scrollTo = vi.fn();
    routerMock.push.mockClear();
    routerMock.replace.mockClear();
    useScanSession.getState().reset();
    useScanSession.getState().setScanResult(fixture);
    loadedImages.length = 0;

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

    canvasContext = {
      beginPath: vi.fn(),
      arc: vi.fn(),
      clip: vi.fn(),
      closePath: vi.fn(),
      drawImage: vi.fn(),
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
    vi.stubGlobal(
      "Image",
      class {
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        private imageSrc = "";

        set src(value: string) {
          this.imageSrc = value;
          loadedImages.push(this);
          queueMicrotask(() => this.onload?.());
        }

        get src() {
          return this.imageSrc;
        }
      },
    );

    shareMock = vi.fn().mockResolvedValue(undefined);
    canShareMock = vi.fn().mockReturnValue(true);
    clipboardWriteTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: shareMock,
    });
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: canShareMock,
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: clipboardWriteTextMock },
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
    expect(payload.text).toBe(expectedShareCaption);
    expect(payload.text).not.toContain("fuckda.store");
    expect(payload.text).not.toContain("https://");
    expect(payload.url).toBe("https://fuckda.store/");
    expect(payload.files).toHaveLength(1);
    expect(payload.files?.[0]).toMatchObject({
      name: "meital-receipt-check.png",
      type: "image/png",
    });
    expect(canShareMock).toHaveBeenCalledWith({
      text: expectedShareCaption,
      title: "מיטל מכסחת המחירים",
      url: "https://fuckda.store/",
      files: [expect.any(File)],
    });
  });

  it("draws the Meital avatar and fuckda.store footer into the generated card", async () => {
    render(<SharePage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "וואטסאפ ←" })).toBeEnabled();
    });

    expect(loadedImages.map((image) => image.src)).toContain("/meital-avatar-192.webp");
    expect(canvasContext.drawImage).toHaveBeenCalledWith(
      expect.objectContaining({ src: "/meital-avatar-192.webp" }),
      894,
      98,
      68,
      68,
    );

    const renderedText = canvasContext.fillText.mock.calls.map(([text]) => text);
    expect(renderedText).toContain("איפה שילמת יותר");
    expect(renderedText).not.toContain("השערוריות הבולטות");
    expect(renderedText).toContain("לבדיקת קבלה -> fuckda.store");
    expect(renderedText).not.toContain("לבדיקת קבלה -> meital.app");
    expect(renderedText).not.toContain("מ");
  });

  it("copies the new production domain with the share text", async () => {
    render(<SharePage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "וואטסאפ ←" })).toBeEnabled();
    });

    fireEvent.click(screen.getByRole("button", { name: "וואטסאפ ←" }));
    fireEvent.click(screen.getByRole("button", { name: "העתקה" }));

    await waitFor(() => {
      expect(clipboardWriteTextMock).toHaveBeenCalledOnce();
    });

    expect(clipboardWriteTextMock.mock.calls[0]?.[0]).toBe(
      `${expectedShareCaption} → https://fuckda.store/`,
    );
    expect(clipboardWriteTextMock.mock.calls[0]?.[0]).not.toContain("meital.app");
  });

  it("returns to the receipt summary without clearing the active session", async () => {
    const sessionId = useScanSession.getState().sessionId;

    render(<SharePage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "חזרה לסיכום" })).toBeEnabled();
    });

    fireEvent.click(screen.getByRole("button", { name: "חזרה לסיכום" }));

    expect(routerMock.push).toHaveBeenCalledWith("/chat");
    expect(useScanSession.getState().sessionId).toBe(sessionId);
    expect(useScanSession.getState().products).toHaveLength(fixture.products.length);
    expect(screen.queryByRole("button", { name: "סיימתי" })).not.toBeInTheDocument();
  });

  it("starts a new receipt from the share screen by clearing the active session", async () => {
    render(<SharePage />);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "קבלה חדשה" })).toBeEnabled();
    });

    fireEvent.click(screen.getByRole("button", { name: "קבלה חדשה" }));

    expect(useScanSession.getState().sessionId).toBeNull();
    expect(useScanSession.getState().products).toEqual([]);
    expect(routerMock.push).toHaveBeenCalledWith("/scan");
  });
});
