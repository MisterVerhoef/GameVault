/**
 * Compact storage for browse-index covers. IGDB `t_cover_big` URLs all share
 * one prefix, so the index stores only the image hash in `coverId` and readers
 * expand it back to the full URL. Non-IGDB or other-size URLs stay in `cover`.
 */
const COVER_BIG_PATTERN =
  /^https:\/\/images\.igdb\.com\/igdb\/image\/upload\/t_cover_big\/([A-Za-z0-9_-]+)\.jpg$/;

const COVER_BIG_PREFIX = "https://images.igdb.com/igdb/image/upload/t_cover_big/";

export interface CompactBrowseCover {
  cover?: string;
  coverId?: string;
}

export function compactBrowseCover(url: string | undefined): CompactBrowseCover {
  if (url === undefined) return {};
  const match = COVER_BIG_PATTERN.exec(url);
  if (match) return { coverId: match[1] };
  return { cover: url };
}

export function expandBrowseCover(record: {
  cover?: string;
  coverId?: string;
}): string | undefined {
  if (record.coverId !== undefined) return `${COVER_BIG_PREFIX}${record.coverId}.jpg`;
  return record.cover;
}
