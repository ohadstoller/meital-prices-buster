import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MeitalAvatar } from "../MeitalAvatar";

describe("MeitalAvatar", () => {
  it("uses optimized raster avatar assets sized for the rendered avatar", () => {
    const { container } = render(<MeitalAvatar size={72} />);

    const image = container.querySelector("img");
    const source = container.querySelector("source");
    expect(image).not.toBeNull();
    expect(source).not.toBeNull();
    expect(image).toHaveAttribute("src", "/meital-avatar-96.webp");
    expect(source).toHaveAttribute(
      "srcset",
      "/meital-avatar-96.webp 96w, /meital-avatar-192.webp 192w"
    );
    expect(source).toHaveAttribute("sizes", "72px");
  });
});
