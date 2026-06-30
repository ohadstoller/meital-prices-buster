import type { Metadata, Viewport } from "next";
import { Heebo, Sora, DM_Mono } from "next/font/google";
import "./globals.css";
import { MetaPixel } from "@/components/MetaPixel";
import { MswProvider } from "@/components/MswProvider";
import { siteMetadata } from "./site-metadata";

const heebo = Heebo({
  subsets: ["hebrew", "latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-heebo",
  display: "swap",
});

const sora = Sora({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-sora",
  display: "swap",
});

const dmMono = DM_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-dm-mono",
  display: "swap",
});

export const metadata: Metadata = siteMetadata;

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#fbf8f1",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="he"
      dir="rtl"
      className={`${heebo.variable} ${sora.variable} ${dmMono.variable} h-full antialiased`}
    >
      <body className="h-dvh overflow-hidden">
        <MswProvider>
          <div className="flex h-dvh items-stretch justify-center sm:py-6">
            <div className="phone-shell relative flex h-full w-full max-w-[420px] flex-col overflow-hidden bg-cream sm:h-[min(820px,calc(100dvh-3rem))]">
              {children}
            </div>
          </div>
        </MswProvider>
        <MetaPixel />
      </body>
    </html>
  );
}
