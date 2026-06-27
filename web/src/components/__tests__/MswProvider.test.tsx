import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

describe("MswProvider", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("unregisters stale MSW workers when browser mocks are disabled", async () => {
    vi.stubEnv("NEXT_PUBLIC_ENABLE_MOCKS", "false");
    const renderEvents: string[] = [];
    const unregisterMock = vi.fn().mockImplementation(async () => {
      renderEvents.push("unregister");
      return true;
    });
    const keepMock = vi.fn().mockResolvedValue(true);
    Object.defineProperty(window.navigator, "serviceWorker", {
      configurable: true,
      value: {
        getRegistrations: vi.fn().mockResolvedValue([
          {
            active: { scriptURL: "http://127.0.0.1:3000/mockServiceWorker.js" },
            unregister: unregisterMock,
          },
          {
            active: { scriptURL: "http://127.0.0.1:3000/other-worker.js" },
            unregister: keepMock,
          },
        ]),
      },
    });

    const { MswProvider } = await import("../MswProvider");
    function RealApp() {
      renderEvents.push("render");
      return <>real app</>;
    }

    render(
      <MswProvider>
        <RealApp />
      </MswProvider>,
    );

    expect(await screen.findByText("real app")).toBeInTheDocument();
    await waitFor(() => expect(unregisterMock).toHaveBeenCalledTimes(1));
    expect(keepMock).not.toHaveBeenCalled();
    expect(renderEvents).toEqual(["unregister", "render"]);
  });
});
