import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatScrollPad } from "../ChatScrollPad";

function mockElementScrollMetrics({
  clientHeight,
  scrollHeight,
}: {
  clientHeight: number;
  scrollHeight: number;
}) {
  const scrollHeightDescriptor = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "scrollHeight",
  );
  const clientHeightDescriptor = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "clientHeight",
  );

  Object.defineProperty(HTMLElement.prototype, "scrollHeight", {
    configurable: true,
    get: () => scrollHeight,
  });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get: () => clientHeight,
  });

  return () => {
    if (scrollHeightDescriptor) {
      Object.defineProperty(HTMLElement.prototype, "scrollHeight", scrollHeightDescriptor);
    } else {
      delete (HTMLElement.prototype as { scrollHeight?: number }).scrollHeight;
    }
    if (clientHeightDescriptor) {
      Object.defineProperty(HTMLElement.prototype, "clientHeight", clientHeightDescriptor);
    } else {
      delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight;
    }
  };
}

describe("ChatScrollPad", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("shows a proportional custom scroll hint during scroll activity and hides it when idle", async () => {
    const restoreMetrics = mockElementScrollMetrics({
      clientHeight: 250,
      scrollHeight: 1_000,
    });
    const scrollToDescriptor = Object.getOwnPropertyDescriptor(
      HTMLElement.prototype,
      "scrollTo",
    );
    HTMLElement.prototype.scrollTo = vi.fn(function scrollTo(
      this: HTMLElement,
      options?: ScrollToOptions | number,
    ) {
      if (typeof options === "object" && typeof options.top === "number") {
        this.scrollTop = options.top;
      }
    });

    try {
      render(
        <ChatScrollPad showScrollHint>
          <div>מסר ראשון</div>
          <div>מסר שני</div>
        </ChatScrollPad>,
      );

      const scrollArea = screen.getByTestId("chat-scroll-pad");
      const track = await screen.findByTestId("chat-scroll-hint-track");
      const thumb = screen.getByTestId("chat-scroll-hint-thumb");

      expect(track).toHaveStyle({ opacity: "0" });
      expect(thumb).toHaveStyle({ height: "25%" });

      vi.useFakeTimers();
      scrollArea.scrollTop = 375;
      fireEvent.scroll(scrollArea);

      expect(track).toHaveStyle({ opacity: "1" });
      expect(thumb).toHaveStyle({ top: "37.5%" });

      act(() => {
        vi.advanceTimersByTime(950);
      });

      expect(track).toHaveStyle({ opacity: "0" });
    } finally {
      restoreMetrics();
      if (scrollToDescriptor) {
        Object.defineProperty(HTMLElement.prototype, "scrollTo", scrollToDescriptor);
      } else {
        delete (HTMLElement.prototype as { scrollTo?: typeof HTMLElement.prototype.scrollTo })
          .scrollTo;
      }
    }
  });

  it("does not render the custom scroll hint when the surface is not opted in", () => {
    const restoreMetrics = mockElementScrollMetrics({
      clientHeight: 250,
      scrollHeight: 1_000,
    });

    try {
      render(
        <ChatScrollPad>
          <div>מסר ראשון</div>
          <div>מסר שני</div>
        </ChatScrollPad>,
      );

      expect(screen.queryByTestId("chat-scroll-hint-thumb")).not.toBeInTheDocument();
    } finally {
      restoreMetrics();
    }
  });
});
