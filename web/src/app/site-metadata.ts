import type { Metadata, MetadataRoute } from "next";

export const siteTitle = "מיטל מכסחת המחירים";
export const siteDescription =
  "העלאת קבלה, ומיטל תחשוף כמה שולם מעבר למה שצריך, ואיפה היה זול יותר.";

export const siteMetadata: Metadata = {
  metadataBase: new URL("https://fuckda.store"),
  title: siteTitle,
  description: siteDescription,
  applicationName: siteTitle,
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: siteTitle,
    description: siteDescription,
    url: "/",
    siteName: siteTitle,
    locale: "he_IL",
    type: "website",
    images: [
      {
        url: "/icon.png",
        width: 512,
        height: 512,
        alt: "מיטל",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: siteTitle,
    description: siteDescription,
    images: ["/icon.png"],
  },
};

export const siteManifest: MetadataRoute.Manifest = {
  name: siteTitle,
  short_name: "מיטל",
  description: siteDescription,
  start_url: "/",
  scope: "/",
  display: "standalone",
  background_color: "#fbf8f1",
  theme_color: "#fbf8f1",
  icons: [
    {
      src: "/favicon.ico",
      sizes: "any",
      type: "image/x-icon",
    },
    {
      src: "/icon.png",
      sizes: "512x512",
      type: "image/png",
    },
    {
      src: "/apple-icon.png",
      sizes: "180x180",
      type: "image/png",
    },
  ],
};
