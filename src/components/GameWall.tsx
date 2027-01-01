"use client";

import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRovingCards } from "@/components/use-roving-cards";
import { GENRE_SORT_OPTIONS, parseGenreSort, type GenreSort } from "@/data/browse";
import type { CatalogueCard } from "@/data/catalogue-card";
import { searchCardAccessibleName, searchCardLabel } from "@/data/search-card-label";
import { GameCoverPlaceholder } from "./cover-placeholder";
import { PlatformIcon } from "./platform-icons";
import CloudStreamingBadge from "./CloudStreamingBadge";
import XboxSeriesFeatureBadges from "./XboxSeriesFeatureBadges";
import { showGenericCloudBadge } from "@/data/card-cloud";

const PAGE_SIZE = 48;
/** Title block plus the grid's vertical gap, added under each cover. */
const CELL_EXTRA = 48;
/** Pre-rendered skeleton tiles for URL search (SSR) and a floor for live search walls. */
export const SEARCH_WALL_SKELETON_SSR_COUNT = PAGE_SIZE;

function skeletonTilesToClearFooter(): number {
  if (typeof window === "undefined") return SEARCH_WALL_SKELETON_SSR_COUNT;
  const columns = columnCount();
  const gap = window.matchMedia("(min-width: 640px)").matches ? 12 : 8;
  const horizontalPad =
    window.matchMedia("(min-width: 1024px)").matches
      ? 64
      : window.matchMedia("(min-width: 640px)").matches
        ? 48
        : 32;
  const contentWidth = Math.max(0, window.innerWidth - horizontalPad);
  const cellWidth = columns > 0 ? (contentWidth - gap * (columns - 1)) / columns : contentWidth;
  const rowStride = cellWidth * (4 / 3) + CELL_EXTRA;
  const rowsBelowFold = Math.ceil(Math.max(0, window.innerHeight - 220) / rowStride);
  return Math.max(SEARCH_WALL_SKELETON_SSR_COUNT, rowsBelowFold * columns);
}

export function searchWallSkeletonCount(catalogueMatches = 0): number {
  return Math.max(catalogueMatches, skeletonTilesToClearFooter());
}

export interface GameWallSection {
  id: string;
  title: string;
  games: CatalogueCard[];
  kind: "games" | "dlc";
}

interface GameWallProps {
  title: string;
  games: CatalogueCard[];
  resetKey: string;
  backHref?: string;
  backLabel?: string;
  emptyLabel?: string;
  titleLevel?: "h1" | "h2";
  focusTitle?: boolean;
  /** Console or family label drawn beside the wall title and back link. */
  platformLabel?: string | null;
  /** Present only when a search mix of base games and DLC should render as separate grids. */
  sections?: GameWallSection[];
  /** Genre results only. Omitted for search, shelves, and platform exclusives. */
  sortValue?: GenreSort;
  onSortChange?: (sort: GenreSort) => void;
  liveSearchLoading?: boolean;
  liveSearchShowSkeletons?: boolean;
  liveSearchSkeletonCount?: number;
  liveSearchExpectedCount?: number;
  liveSearchStatus?: ReactNode;
  /** Search results: one tab stop per grid with arrow-key roving and first-click navigation. */
  rovingSearchCards?: boolean;
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduced(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);
  return reduced;
}

function CoverSkeleton({ reducedMotion }: { reducedMotion: boolean }) {
  const pulse = reducedMotion ? "" : "animate-pulse";
  return (
    <li className="min-w-0" aria-hidden="true">
      <span className={`relative block aspect-[3/4] overflow-hidden rounded-md bg-card ring-1 ring-white/10 ${pulse}`} />
      <span className={`mt-1 block h-8 rounded bg-card/80 ${pulse}`} />
    </li>
  );
}

function GenreSortControl({ value, onChange }: { value: GenreSort; onChange: (sort: GenreSort) => void }) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-1 sm:w-auto">
      <label htmlFor="genre-sort" className="text-sm font-medium text-muted">
        Sort
      </label>
      <select
        id="genre-sort"
        value={value}
        onChange={(event) => onChange(parseGenreSort(event.target.value))}
        className="min-h-11 w-full min-w-0 rounded-full border border-black/10 bg-card px-3 text-sm text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-accent dark:border-white/15 sm:w-auto sm:max-w-full"
      >
        {GENRE_SORT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function countLabel(count: number, kind: "games" | "dlc" | "results") {
  if (kind === "dlc") return count === 1 ? "1 DLC" : `${count} DLC`;
  if (kind === "results") return count === 1 ? "1 result" : `${count} results`;
  return count === 1 ? "1 game" : `${count} games`;
}

function columnCount() {
  if (window.matchMedia("(min-width: 1536px)").matches) return 12;
  if (window.matchMedia("(min-width: 1280px)").matches) return 10;
  if (window.matchMedia("(min-width: 1024px)").matches) return 8;
  if (window.matchMedia("(min-width: 768px)").matches) return 6;
  if (window.matchMedia("(min-width: 640px)").matches) return 4;
  return 3;
}

interface GridWindow {
  columns: number;
  start: number;
  end: number;
  padTop: number;
  padBottom: number;
}

function SearchCoverCard({ game, label }: { game: CatalogueCard; label: string }) {
  return (
    <li className="min-w-0">
      <Link
        href={`/game/${game.id}`}
        prefetch={false}
        data-roving-card=""
        data-card-id={game.id}
        aria-label={searchCardAccessibleName(game, label)}
        onMouseDown={(event) => {
          if (event.button === 0) event.preventDefault();
        }}
        className="group relative block w-full rounded-md focus:outline-none focus-visible:z-10"
      >
        <span className="relative block aspect-[3/4] overflow-hidden rounded-md bg-card shadow-md ring-1 ring-black/10 transition group-hover:ring-accent/60 dark:ring-white/10">
          {!game.cover?.url ? (
            <span className="absolute inset-0">
              <GameCoverPlaceholder title={game.title} />
            </span>
          ) : (
            <span className="absolute inset-0 bg-gradient-to-br from-zinc-800 via-zinc-900 to-black" aria-hidden="true" />
          )}
          {game.xboxSeriesFeatures && game.xboxSeriesFeatures.length > 0 ? (
            <XboxSeriesFeatureBadges features={game.xboxSeriesFeatures} />
          ) : null}
          {game.cloudServices && showGenericCloudBadge(game) ? (
            <CloudStreamingBadge services={game.cloudServices} />
          ) : null}
          {game.cover?.url && (
            <Image
              src={game.cover.url}
              alt=""
              fill
              unoptimized
              loading="lazy"
              sizes="(max-width: 640px) 33vw, (max-width: 1024px) 16vw, 10vw"
              className="object-cover"
            />
          )}
        </span>
        <span className="mt-1 line-clamp-2 text-[11px] font-medium leading-tight text-foreground/90 sm:text-xs">
          {label}
        </span>
        <span
          data-focus-ring=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 rounded-md ring-2 ring-transparent ring-inset group-focus-visible:ring-accent"
        />
      </Link>
    </li>
  );
}

function CoverGrid({
  games,
  pendingSkeletons = 0,
  reducedMotion = false,
  skeletonOnly = false,
  rovingSearchCards = false,
}: {
  games: CatalogueCard[];
  pendingSkeletons?: number;
  reducedMotion?: boolean;
  skeletonOnly?: boolean;
  rovingSearchCards?: boolean;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const roving = useRovingCards(skeletonOnly ? pendingSkeletons : games.length);
  const gridRef = rovingSearchCards ? roving.ref : hostRef;
  const [gridWindow, setGridWindow] = useState<GridWindow | null>(null);
  const fallback = games.slice(0, Math.min(games.length, PAGE_SIZE));

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let frame = 0;
    const measure = () => {
      const columns = columnCount();
      const style = window.getComputedStyle(host);
      const horizontalPad = Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight);
      const gap = window.matchMedia("(min-width: 640px)").matches ? 12 : 8;
      const contentWidth = Math.max(0, host.clientWidth - horizontalPad);
      const cellWidth = columns > 0 ? (contentWidth - gap * (columns - 1)) / columns : contentWidth;
      const rowStride = cellWidth * (4 / 3) + CELL_EXTRA;
      const layoutLength = skeletonOnly ? pendingSkeletons : games.length;
      const rowCount = Math.ceil(layoutLength / columns);
      const top = host.getBoundingClientRect().top;
      const startRow = Math.max(0, Math.floor(-top / rowStride) - 2);
      const endRow = Math.min(rowCount, Math.ceil((-top + window.innerHeight) / rowStride) + 2);
      const next: GridWindow = {
        columns,
        start: startRow * columns,
        end: Math.min(layoutLength, endRow * columns),
        padTop: startRow * rowStride,
        padBottom: Math.max(0, (rowCount - endRow) * rowStride),
      };
      setGridWindow((current) => (
        current
        && current.columns === next.columns
        && current.start === next.start
        && current.end === next.end
        && Math.abs(current.padTop - next.padTop) < 1
        && Math.abs(current.padBottom - next.padBottom) < 1
          ? current
          : next
      ));
    };
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };
    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    const resize = new ResizeObserver(schedule);
    resize.observe(host);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      resize.disconnect();
    };
  }, [games.length, skeletonOnly, pendingSkeletons]);

  const shown = skeletonOnly ? [] : gridWindow ? games.slice(gridWindow.start, gridWindow.end) : fallback;
  const columnsClass = gridWindow ? undefined : "grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10 2xl:grid-cols-12";
  const skeletonSlice =
    skeletonOnly && pendingSkeletons > 0
      ? gridWindow
        ? { start: gridWindow.start, count: Math.max(0, Math.min(pendingSkeletons, gridWindow.end) - gridWindow.start) }
        : { start: 0, count: pendingSkeletons }
      : null;

  return (
    <div
      ref={gridRef}
      className={`px-4 sm:px-6 lg:px-8${skeletonOnly ? " gv-search-skeleton-grid-host" : ""}`}
      style={{ overflowAnchor: "none" }}
      onFocus={rovingSearchCards ? roving.onFocus : undefined}
    >
      {gridWindow && gridWindow.padTop > 0 ? <div style={{ height: gridWindow.padTop }} /> : null}
      <ul
        className={`grid gap-x-2 gap-y-3 sm:gap-x-3 ${columnsClass ?? ""}`}
        style={gridWindow ? { gridTemplateColumns: `repeat(${gridWindow.columns}, minmax(0, 1fr))` } : undefined}
      >
        {shown.map((game) => {
          const label = searchCardLabel(game, games);
          if (rovingSearchCards) {
            return <SearchCoverCard key={game.id} game={game} label={label} />;
          }
          return (
            <li key={game.id} className="min-w-0">
              <Link
                href={`/game/${game.id}`}
                prefetch={false}
                className="group block rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                aria-label={searchCardAccessibleName(game, label)}
              >
                <span className="relative block aspect-[3/4] overflow-hidden rounded-md bg-card shadow-md ring-1 ring-black/10 transition group-hover:ring-accent/60">
                  {!game.cover?.url ? (
                    <span className="absolute inset-0">
                      <GameCoverPlaceholder title={game.title} />
                    </span>
                  ) : (
                    <span className="absolute inset-0 bg-gradient-to-br from-zinc-800 via-zinc-900 to-black" aria-hidden="true" />
                  )}
                  {game.xboxSeriesFeatures && game.xboxSeriesFeatures.length > 0 ? (
                    <XboxSeriesFeatureBadges features={game.xboxSeriesFeatures} />
                  ) : null}
                  {game.cloudServices && showGenericCloudBadge(game) ? (
                    <CloudStreamingBadge services={game.cloudServices} />
                  ) : null}
                  {game.cover?.url && (
                    <Image
                      src={game.cover.url}
                      alt=""
                      fill
                      unoptimized
                      loading="lazy"
                      sizes="(max-width: 640px) 33vw, (max-width: 1024px) 16vw, 10vw"
                      className="object-cover"
                    />
                  )}
                </span>
                <span className="mt-1 line-clamp-2 text-[11px] font-medium leading-tight text-foreground/90 sm:text-xs">
                  {label}
                </span>
              </Link>
            </li>
          );
        })}
        {skeletonSlice
          ? Array.from({ length: skeletonSlice.count }).map((_, index) => (
              <CoverSkeleton key={`pending-${skeletonSlice.start + index}`} reducedMotion={reducedMotion} />
            ))
          : pendingSkeletons > 0 && (!gridWindow || gridWindow.end >= games.length)
            ? Array.from({ length: pendingSkeletons }).map((_, index) => (
                <CoverSkeleton key={`pending-${index}`} reducedMotion={reducedMotion} />
              ))
            : null}
      </ul>
      {gridWindow && gridWindow.padBottom > 0 ? <div style={{ height: gridWindow.padBottom }} /> : null}
    </div>
  );
}

export default function GameWall({
  title,
  games,
  resetKey,
  backHref,
  backLabel,
  emptyLabel,
  sections,
  titleLevel = "h1",
  focusTitle = true,
  platformLabel,
  sortValue,
  onSortChange,
  liveSearchLoading = false,
  liveSearchShowSkeletons = false,
  liveSearchSkeletonCount = 8,
  liveSearchExpectedCount,
  liveSearchStatus,
  rovingSearchCards = false,
}: GameWallProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  const rawPendingSkeletons =
    liveSearchLoading && liveSearchShowSkeletons ? liveSearchSkeletonCount : 0;
  const skeletonOnly = rawPendingSkeletons > 0 && games.length === 0;
  const pendingSkeletons = skeletonOnly
    ? searchWallSkeletonCount(liveSearchExpectedCount ?? rawPendingSkeletons)
    : rawPendingSkeletons;
  const split = !skeletonOnly && sections && sections.length > 0 ? sections : null;
  const total = split
    ? split.reduce((count, section) => count + section.games.length, 0)
    : games.length > 0
      ? games.length
      : (liveSearchExpectedCount ?? 0);
  const HeadingTag = titleLevel === "h2" ? "h2" : "h1";

  useEffect(() => {
    if (!focusTitle || resetKey.startsWith("search:")) return;
    headingRef.current?.focus();
  }, [resetKey, focusTitle]);

  return (
    <section
      aria-labelledby="game-wall-heading"
      className={skeletonOnly ? "gv-search-pending-wall mb-10" : "mb-10"}
    >
      <div className="mb-4 flex flex-col gap-2 px-4 sm:flex-row sm:items-end sm:justify-between sm:px-6 lg:px-8">
        <div>
          <HeadingTag
            id="game-wall-heading"
            ref={headingRef}
            tabIndex={-1}
            className="flex flex-wrap items-center gap-2 text-xl font-bold tracking-tight text-foreground focus:outline-none sm:text-2xl"
          >
            {platformLabel ? <PlatformIcon name={platformLabel} className="h-6 w-6 shrink-0" /> : null}
            {title}
          </HeadingTag>
          <p className="mt-1 flex min-h-5 items-center text-sm text-muted" aria-live="polite">
            {liveSearchStatus && (liveSearchLoading || (liveSearchShowSkeletons && games.length === 0))
              ? liveSearchStatus
              : countLabel(total, split ? "results" : "games")}
          </p>
        </div>
        {onSortChange || (backHref && backLabel) ? (
          <div className="flex w-full min-w-0 flex-col items-start gap-2 sm:w-auto sm:items-end">
            {onSortChange ? <GenreSortControl value={sortValue ?? "default"} onChange={onSortChange} /> : null}
            {backHref && backLabel ? (
              <Link
                href={backHref}
                className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-full px-3 text-sm font-medium text-muted transition hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:self-end"
              >
                {platformLabel ? <PlatformIcon name={platformLabel} className="h-4 w-4 shrink-0" /> : null}
                {backLabel}
              </Link>
            ) : null}
          </div>
        ) : null}
      </div>

      {total === 0 && !skeletonOnly ? (
        <p className="mx-auto max-w-[1920px] px-4 text-sm text-muted sm:px-6 lg:px-8">
          No games in the catalogue match {emptyLabel ?? title}.
        </p>
      ) : split ? (
        <div className="flex flex-col gap-10">
          {split.map((section) => (
            <section key={section.id} aria-labelledby={`game-wall-${section.id}`} className="border-t border-white/10 pt-8 first:border-t-0 first:pt-0">
              <div className="mb-4 px-4 sm:px-6 lg:px-8">
                <h2 id={`game-wall-${section.id}`} className="text-lg font-bold tracking-tight text-foreground">
                  {section.title}
                </h2>
                <p className="mt-1 text-sm text-muted">{countLabel(section.games.length, section.kind)}</p>
              </div>
              <CoverGrid
                games={section.games}
                pendingSkeletons={section.kind === "games" ? pendingSkeletons : 0}
                reducedMotion={reducedMotion}
                rovingSearchCards={rovingSearchCards}
              />
            </section>
          ))}
        </div>
      ) : (
        <CoverGrid
          games={games}
          pendingSkeletons={pendingSkeletons}
          reducedMotion={reducedMotion}
          skeletonOnly={skeletonOnly}
          rovingSearchCards={rovingSearchCards}
        />
      )}
    </section>
  );
}
