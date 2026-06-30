// @vitest-environment node

import { describe, expect, it } from "vitest";
import { siteMetadata } from "../site-metadata";
import manifest from "../manifest";

describe("app metadata", () => {
  it("uses the production custom domain as metadata base", () => {
    expect(siteMetadata.metadataBase?.toString()).toBe("https://fuckda.store/");
  });

  it("uses Meital avatar assets for shared metadata", () => {
    expect(siteMetadata.openGraph).toMatchObject({
      images: [
        {
          url: "/icon.png",
          width: 512,
          height: 512,
          alt: "מיטל",
        },
      ],
    });
    expect(siteMetadata.twitter).toMatchObject({
      card: "summary",
      images: ["/icon.png"],
    });
  });

  it("publishes install metadata with Meital icons", () => {
    expect(manifest()).toMatchObject({
      name: "מיטל מכסחת המחירים",
      short_name: "מיטל",
      icons: [
        { src: "/favicon.ico", sizes: "any", type: "image/x-icon" },
        { src: "/icon.png", sizes: "512x512", type: "image/png" },
        { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
      ],
    });
  });
});
