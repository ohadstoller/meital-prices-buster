"use client";

import { useEffect, useRef } from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";

type MetaFbq = (command: string, eventName: string, ...args: unknown[]) => void;

declare global {
  interface Window {
    fbq?: MetaFbq;
    _fbq?: MetaFbq;
  }
}

const PIXEL_ID_PATTERN = /^\d+$/;

export function MetaPixel() {
  const pixelId = normalizeMetaPixelId(process.env.NEXT_PUBLIC_META_PIXEL_ID);
  const pathname = usePathname();
  const previousPathname = useRef(pathname);

  useEffect(() => {
    if (!pixelId || previousPathname.current === pathname) return;
    previousPathname.current = pathname;
    window.fbq?.("track", "PageView");
  }, [pathname, pixelId]);

  if (!pixelId) return null;

  return (
    <>
      <Script
        id="meta-pixel-bootstrap"
        strategy="afterInteractive"
        dangerouslySetInnerHTML={{
          __html: buildMetaPixelBootstrapScript(pixelId),
        }}
      />
      <noscript>
        {/* eslint-disable-next-line @next/next/no-img-element -- Meta's noscript fallback requires a raw tracking pixel image. */}
        <img
          height="1"
          width="1"
          style={{ display: "none" }}
          src={buildMetaPixelNoscriptUrl(pixelId)}
          alt=""
        />
      </noscript>
    </>
  );
}

export function normalizeMetaPixelId(value: string | undefined) {
  const pixelId = value?.trim();
  if (!pixelId || !PIXEL_ID_PATTERN.test(pixelId)) return null;
  return pixelId;
}

function buildMetaPixelBootstrapScript(pixelId: string) {
  return `
!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('set', 'autoConfig', false, '${pixelId}');
fbq('init', '${pixelId}');
fbq('track', 'PageView');
`.trim();
}

export function buildMetaPixelNoscriptUrl(pixelId: string) {
  return `https://www.facebook.com/tr?id=${pixelId}&ev=PageView&noscript=1`;
}
