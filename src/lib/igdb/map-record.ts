import { normalizeExternalGame } from "@/data/catalogue";
import type { Game } from "@/data/games";
import { asIgdbRawGame, normalizeIgdbRecord } from "./normalize-record";

/** Map a raw IGDB games API record into the canonical {@link Game} shape. */
export function mapIgdbApiRecord(record: unknown): Game | null {
  const raw = asIgdbRawGame(record);
  if (!raw.id || !raw.name) return null;
  const normalized = normalizeIgdbRecord(raw);
  if (normalized.platforms.length === 0) return null;
  try {
    return normalizeExternalGame(
      normalized,
      "igdb",
      new Date().toISOString().slice(0, 10),
    );
  } catch {
    return null;
  }
}
