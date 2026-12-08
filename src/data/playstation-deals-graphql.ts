/** Undocumented PlayStation Store GraphQL (persisted queries); hashes may change when the web store ships. */
const GRAPHQL_ORIGIN = "https://web.np.playstation.com/api/graphql/v1/op";
const EMS_CLIENT_ID = "b6de8d4d-bf9b-11ee-ad2a-aea73dc1ea43";

const QUERY_HASHES = {
  getExperience: "b5078800ed1bdebee9800979f9306abeadc5169030263f7095fe573b12e52270",
  categoryGridRetrieve: "88c0b9a1273c6d320c51cd73e390924e21ae28bf09f01cde8b84b1034b16cd03",
} as const;

const USER_AGENT = "GameVault/1.0 (+https://github.com/gamevault; personal catalogue app)";

const PAGE_SIZE = 24;
const MAX_PAGES = 50;
const PAGE_CONCURRENCY_MIN = 4;
const PAGE_CONCURRENCY_MAX = 6;
export const PAGE_CONCURRENCY = 5;
const PAGE_ATTEMPTS = 2;
const RETRY_DELAY_MS = 150;

export interface PlayStationGraphqlOptions {
  signal?: AbortSignal;
}

class PlayStationGraphqlHttpError extends Error {
  readonly status: number;

  constructor(status: number, operationName: string) {
    super(`PlayStation GraphQL HTTP ${status} for ${operationName}`);
    this.name = "PlayStationGraphqlHttpError";
    this.status = status;
  }
}

async function playstationPersistedQuery<T>(
  operationName: string,
  hash: string,
  variables: Record<string, unknown>,
  options?: PlayStationGraphqlOptions,
): Promise<T> {
  const url = new URL(GRAPHQL_ORIGIN);
  url.searchParams.set("operationName", operationName);
  url.searchParams.set("variables", JSON.stringify(variables));
  url.searchParams.set("extensions", JSON.stringify({ persistedQuery: { version: 1, sha256Hash: hash } }));

  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      "Accept-Language": "nl-NL",
      "User-Agent": USER_AGENT,
      "x-apollo-operation-name": operationName,
    },
    cache: "no-store",
    signal: options?.signal,
  });

  if (!response.ok) {
    throw new PlayStationGraphqlHttpError(response.status, operationName);
  }

  const body = await response.json() as { errors?: { message?: string }[]; data?: unknown };
  if (body.errors?.length) {
    throw new Error(body.errors.map((entry) => entry.message ?? "GraphQL error").join("; "));
  }
  return body as T;
}

/**
 * Runs `fn` over `items` with at most `limit` calls in flight. Results are returned in
 * input order. Stops launching new work after the first rejection and rejects with that error.
 */
export async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  let failed = false;

  const worker = async (): Promise<void> => {
    while (!failed && nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      try {
        results[index] = await fn(items[index], index);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  };

  const workerCount = Math.max(1, Math.min(limit, items.length));
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}

export async function fetchDealsCategoryId(options?: PlayStationGraphqlOptions): Promise<string> {
  const body = await playstationPersistedQuery<{ data?: { emsExperienceRetrieve?: unknown } }>(
    "getExperience",
    QUERY_HASHES.getExperience,
    { clientId: EMS_CLIENT_ID, alias: "deals" },
    options,
  );
  const { assertPlayStationExperience } = await import("./playstation-deals-schema");
  return assertPlayStationExperience(body);
}

export interface CategoryGridPageResult {
  grid: import("./playstation-deals-schema").CategoryGridRetrievePayload;
  isLast: boolean;
  nextOffset: number;
}

export async function fetchCategoryGridPage(
  categoryId: string,
  offset: number,
  options?: PlayStationGraphqlOptions,
): Promise<CategoryGridPageResult> {
  const body = await playstationPersistedQuery<{ data?: { categoryGridRetrieve?: unknown } }>(
    "categoryGridRetrieve",
    QUERY_HASHES.categoryGridRetrieve,
    {
      id: categoryId,
      pageArgs: { size: PAGE_SIZE, offset },
      sortBy: null,
      filterBy: [],
      facetOptions: [],
    },
    options,
  );
  const { assertCategoryGridRetrieve } = await import("./playstation-deals-schema");
  const grid = assertCategoryGridRetrieve(body);
  const isLast = grid.pageInfo?.isLast === true;
  const nextOffset = offset + (grid.pageInfo?.size ?? PAGE_SIZE);
  return { grid, isLast, nextOffset };
}

function isRetryablePageError(error: unknown): boolean {
  if (error instanceof PlayStationGraphqlHttpError) {
    return error.status === 429 || error.status >= 500;
  }
  // Network errors, GraphQL errors and schema/validation errors are retryable.
  return true;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchCategoryGridPageWithRetry(
  categoryId: string,
  offset: number,
  signal?: AbortSignal,
): Promise<CategoryGridPageResult> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= PAGE_ATTEMPTS; attempt += 1) {
    try {
      return await fetchCategoryGridPage(categoryId, offset, { signal });
    } catch (error) {
      lastError = error;
      if (attempt === PAGE_ATTEMPTS || !isRetryablePageError(error)) break;
      await sleep(RETRY_DELAY_MS);
    }
  }
  const cause = lastError instanceof Error ? lastError.message : String(lastError);
  throw new Error(`PlayStation deals page at offset ${offset} failed: ${cause}`, { cause: lastError });
}

function clampConcurrency(concurrency: number | undefined): number {
  const value = concurrency ?? PAGE_CONCURRENCY;
  return Math.min(PAGE_CONCURRENCY_MAX, Math.max(PAGE_CONCURRENCY_MIN, value));
}

export interface FetchAllDealsGridPagesOptions extends PlayStationGraphqlOptions {
  concurrency?: number;
}

export async function fetchAllDealsGridPages(
  categoryId: string,
  options?: FetchAllDealsGridPagesOptions,
): Promise<import("./playstation-deals-schema").CategoryGridRetrievePayload[]> {
  const signal = options?.signal;
  const first = await fetchCategoryGridPageWithRetry(categoryId, 0, signal);
  const pages: import("./playstation-deals-schema").CategoryGridRetrievePayload[] = [first.grid];

  const firstPageInfo = first.grid.pageInfo;
  if (firstPageInfo?.isLast === true) return pages;

  const pageSize = firstPageInfo?.size ?? PAGE_SIZE;
  const totalCount = firstPageInfo?.totalCount;

  if (typeof totalCount !== "number") {
    // No totalCount: fetch sequentially until the last page or the page cap.
    let offset = pageSize;
    for (let page = 1; page < MAX_PAGES; page += 1) {
      const result = await fetchCategoryGridPageWithRetry(categoryId, offset, signal);
      pages.push(result.grid);
      if (result.isLast) break;
      offset = result.nextOffset;
    }
    return pages;
  }

  const pageCount = Math.min(MAX_PAGES, Math.ceil(totalCount / pageSize));
  const offsets: number[] = [];
  for (let i = 1; i < pageCount; i += 1) {
    offsets.push(i * pageSize);
  }
  const remaining = await mapWithConcurrency(
    offsets,
    clampConcurrency(options?.concurrency),
    async (offset) => (await fetchCategoryGridPageWithRetry(categoryId, offset, signal)).grid,
  );
  return [...pages, ...remaining];
}
