export interface DealsStatusLine {
  text: string;
  dateTime: string | null;
  label: string | null;
  /** Text rendered before the <time> element (equals text when label is null). */
  before: string;
  /** Text rendered after the <time> element (empty when label is null). */
  after: string;
}

/** Formats an ISO timestamp in Amsterdam time, nl-NL medium date + short time. */
export function formatDealsTimeAmsterdam(iso: string | null | undefined): string | null {
  if (iso == null) return null;
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return null;
  return new Intl.DateTimeFormat("nl-NL", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Amsterdam",
  }).format(parsed);
}

export interface PlayStationDealsStatusInput {
  status: "live" | "cached" | "unavailable";
  updatedAt?: string;
  lastUpdated?: string;
}

/**
 * Builds the /deals subtitle for PlayStation from the data timestamp only
 * (never the render time), so stale snapshots can never look live.
 */
export function buildPlayStationDealsStatusLine(ps: PlayStationDealsStatusInput): DealsStatusLine {
  const dataTimestamp = ps.lastUpdated ?? ps.updatedAt ?? null;
  const label = formatDealsTimeAmsterdam(dataTimestamp);
  const dateTime = label !== null ? dataTimestamp : null;

  if (ps.status === "cached") {
    if (label !== null) {
      return {
        text: `Outdated prices from ${label} · live update failed`,
        dateTime,
        label,
        before: "Outdated prices from ",
        after: " · live update failed",
      };
    }
    return {
      text: "Outdated prices · live update failed",
      dateTime: null,
      label: null,
      before: "Outdated prices · live update failed",
      after: "",
    };
  }

  if (ps.status === "unavailable") {
    return {
      text: "PlayStation deals are temporarily unavailable",
      dateTime: null,
      label: null,
      before: "PlayStation deals are temporarily unavailable",
      after: "",
    };
  }

  if (label !== null) {
    return {
      text: `Live PlayStation Store NL deals · Last updated ${label}`,
      dateTime,
      label,
      before: "Live PlayStation Store NL deals · Last updated ",
      after: "",
    };
  }
  return {
    text: "Live PlayStation Store NL deals",
    dateTime: null,
    label: null,
    before: "Live PlayStation Store NL deals",
    after: "",
  };
}
