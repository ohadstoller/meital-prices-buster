import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

let currentPathname = "/scan";

vi.mock("next/navigation", () => ({
  usePathname: () => currentPathname,
}));

vi.mock("next/script", () => ({
  default: ({
    id,
    dangerouslySetInnerHTML,
  }: {
    id: string;
    dangerouslySetInnerHTML?: { __html: string };
  }) => (
    <script
      data-testid={id}
      id={id}
      dangerouslySetInnerHTML={dangerouslySetInnerHTML}
    />
  ),
}));

describe("MetaPixel", () => {
  afterEach(() => {
    currentPathname = "/scan";
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    Reflect.deleteProperty(window, "fbq");
  });

  it("does not render or track when the public pixel id is missing", async () => {
    vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "");
    const { MetaPixel } = await import("../MetaPixel");

    const { container } = render(<MetaPixel />);

    expect(container).toBeEmptyDOMElement();
    expect(window.fbq).toBeUndefined();
  });

  it("renders a PageView-only Meta Pixel bootstrap with automatic events disabled", async () => {
    vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", " 1735552180780313 ");
    const { MetaPixel, buildMetaPixelNoscriptUrl } = await import("../MetaPixel");

    const { container } = render(<MetaPixel />);

    const bootstrap = screen.getByTestId("meta-pixel-bootstrap");
    expect(bootstrap.innerHTML).toContain("https://connect.facebook.net/en_US/fbevents.js");
    expect(bootstrap.innerHTML).toContain("fbq('set', 'autoConfig', false, '1735552180780313');");
    expect(bootstrap.innerHTML).toContain("fbq('init', '1735552180780313');");
    expect(bootstrap.innerHTML).toContain("fbq('track', 'PageView');");
    expect(bootstrap.innerHTML).not.toContain("trackCustom");
    expect(bootstrap.innerHTML).not.toContain("em:");
    expect(bootstrap.innerHTML).not.toContain("ph:");

    expect(container.querySelector("noscript")).toBeInTheDocument();
    expect(buildMetaPixelNoscriptUrl("1735552180780313")).toBe(
      "https://www.facebook.com/tr?id=1735552180780313&ev=PageView&noscript=1",
    );
  });

  it("tracks PageView on client-side route changes after the initial bootstrap", async () => {
    vi.stubEnv("NEXT_PUBLIC_META_PIXEL_ID", "1735552180780313");
    window.fbq = vi.fn();
    const { MetaPixel } = await import("../MetaPixel");

    const { rerender } = render(<MetaPixel />);
    expect(window.fbq).not.toHaveBeenCalled();

    currentPathname = "/chat";
    rerender(<MetaPixel />);

    await waitFor(() => {
      expect(window.fbq).toHaveBeenCalledWith("track", "PageView");
    });
    expect(window.fbq).toHaveBeenCalledTimes(1);
  });
});
