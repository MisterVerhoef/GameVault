import type { CSSProperties } from "react";
import { screenshotSources } from "@/data/screenshot-srcset";

/**
 * Screenshot thumbnail on the game detail page. IGDB `t_screenshot_huge` URLs
 * get a responsive srcSet of smaller IGDB variants served straight from the
 * IGDB CDN (no /_next/image optimizer); any other URL renders as a plain img
 * exactly as before. The inline style mirrors next/image `fill` so the layout
 * is unchanged.
 */
const FILL_STYLE: CSSProperties = {
  position: "absolute",
  height: "100%",
  width: "100%",
  left: 0,
  top: 0,
  right: 0,
  bottom: 0,
  color: "transparent",
};

interface ScreenshotImageProps {
  src: string;
  alt: string;
  className?: string;
  sizes: string;
}

export default function ScreenshotImage({ src, alt, className, sizes }: ScreenshotImageProps) {
  const sources = screenshotSources(src);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- served directly from the IGDB CDN, intentionally bypassing the Next image optimizer
    <img
      src={sources ? sources.src : src}
      srcSet={sources ? sources.srcSet : undefined}
      sizes={sources ? sizes : undefined}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={className}
      style={FILL_STYLE}
    />
  );
}
