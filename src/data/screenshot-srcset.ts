/**
 * Responsive thumbnails for IGDB screenshots. IGDB serves the same image in
 * several `t_` sizes, so a `t_screenshot_huge` URL can be swapped for smaller
 * variants in `srcSet` while the anchor still links to the original full-size
 * URL. URLs that are not IGDB `t_screenshot_huge` JPEGs get no srcSet and are
 * rendered unchanged.
 */
const SCREENSHOT_HUGE_PATTERN =
  /^https:\/\/images\.igdb\.com\/igdb\/image\/upload\/t_screenshot_huge\/([A-Za-z0-9_-]+)\.jpg$/;

const SCREENSHOT_UPLOAD_PREFIX = "https://images.igdb.com/igdb/image/upload/";

const SCREENSHOT_VARIANTS = [
  { size: "t_screenshot_med", width: 555 },
  { size: "t_screenshot_big", width: 940 },
  { size: "t_screenshot_huge", width: 1280 },
] as const;

export interface ScreenshotSources {
  src: string;
  srcSet: string;
}

export function screenshotSources(url: string): ScreenshotSources | undefined {
  const match = SCREENSHOT_HUGE_PATTERN.exec(url);
  if (!match) return undefined;
  const variantUrl = (size: string) => `${SCREENSHOT_UPLOAD_PREFIX}${size}/${match[1]}.jpg`;
  return {
    src: variantUrl("t_screenshot_big"),
    srcSet: SCREENSHOT_VARIANTS.map(
      (variant) => `${variantUrl(variant.size)} ${variant.width}w`,
    ).join(", "),
  };
}
