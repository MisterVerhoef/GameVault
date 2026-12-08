import { resolveIgdbPlatform } from "@/data/platforms";
import type { IgdbBasicGame } from "./types";

function coverUrl(image: { url?: string } | undefined): { url: string } | undefined {
  const raw = image?.url?.replace(/^\/\//, "https://");
  if (!raw) return undefined;
  const url = raw.replace(/\/t_[^/]+\//, "/t_cover_big/");
  return { url };
}

export function mapIgdbBasicRecord(record: unknown): IgdbBasicGame | null {
  if (!record || typeof record !== "object") return null;
  const raw = record as {
    id?: unknown;
    name?: unknown;
    platforms?: { name?: string }[] | null;
    first_release_date?: unknown;
    cover?: { url?: string } | null;
  };
  if (!raw.id || typeof raw.name !== "string") return null;
  const platforms = (raw.platforms ?? [])
    .map((platform) => platform?.name)
    .filter((name): name is string => typeof name === "string" && name.length > 0)
    .map((name) => resolveIgdbPlatform(name).variant || name.trim());
  const releaseYear = typeof raw.first_release_date === "number" && Number.isFinite(raw.first_release_date)
    ? new Date(raw.first_release_date * 1000).getUTCFullYear()
    : undefined;
  const cover = coverUrl(raw.cover ?? undefined);
  return {
    id: String(raw.id),
    title: raw.name,
    ...(cover ? { cover } : {}),
    ...(releaseYear != null ? { releaseYear } : {}),
    ...(platforms.length > 0 ? { platforms } : {}),
  };
}