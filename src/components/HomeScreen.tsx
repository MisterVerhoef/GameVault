"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Navbar from "@/components/Navbar";
import Hero from "@/components/Hero";
import GameRow from "@/components/GameRow";
import GameWall, { SEARCH_WALL_SKELETON_SSR_COUNT, searchWallSkeletonCount } from "@/components/GameWall";
import { useLibrary } from "@/context/LibraryContext";
import { browseQuery, type GenreSort } from "@/data/browse";
import { useBrowseCatalogue } from "@/data/load-browse-catalogue";
import {
  buildLibraryView,
  readHomeQuery,
  sameHomeQuery,
  type LibraryView,
} from "@/data/library-view";
import { useIgdbLiveSearch } from "@/data/use-igdb-live-search";

function liveSearchSearchingStatus() {
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-muted border-t-transparent"
        aria-hidden="true"
      />
      Searching…
    </span>
  );
}

function buildPendingSearchView(initialView: LibraryView, term: string): LibraryView {
  const trimmed = term.trim();
  return {
    ...initialView,
    query: { ...initialView.query, search: trimmed },
    searching: true,
    trimmedSearch: trimmed,
    wall: {
      key: `search:${trimmed}:pending`,
      title: trimmed.length > 0 ? `Search results for "${trimmed}"` : "Search results",
      games: [],
      backHref: "/",
      backLabel: "All games",
      emptyLabel: trimmed.length > 0 ? `"${trimmed}"` : "your search",
    },
  };
}

function HomeMainBody({
  view,
  queryDirty,
  catalogueFailed,
  catalogueReady,
  genreSort,
  onSortChange,
  wallGames,
  wallSections,
  hybridSearchLoading,
  hybridSearchShowSkeletons,
  hybridSearchSkeletonCount,
  hybridSearchExpectedCount,
  searchPending = false,
  rovingSearchCards = false,
}: {
  view: LibraryView;
  queryDirty: boolean;
  catalogueFailed: boolean;
  catalogueReady: boolean;
  genreSort: boolean;
  onSortChange: (sort: GenreSort) => void;
  wallGames: NonNullable<LibraryView["wall"]>["games"];
  wallSections: NonNullable<LibraryView["wall"]>["sections"];
  hybridSearchLoading: boolean;
  hybridSearchShowSkeletons: boolean;
  hybridSearchSkeletonCount: number;
  hybridSearchExpectedCount?: number;
  /** URL search term present but the catalogue is not loaded yet: show the results skeleton, never the hero. */
  searchPending?: boolean;
  rovingSearchCards?: boolean;
}) {
  const featured = view.heroGames[0] ?? view.featuredGame;
  const hybridSearchActive = view.searching;
  const showSkeletons = searchPending || (hybridSearchActive && hybridSearchShowSkeletons);
  const loading = searchPending || (hybridSearchActive && hybridSearchLoading);

  return (
    <main id="main-content" tabIndex={-1} className="flex-1 scroll-mt-20 focus:outline-none">
      {queryDirty && !catalogueReady ? (
        <p
          className="mx-auto max-w-[1920px] px-4 pt-4 text-sm text-muted sm:px-6 lg:px-8"
          role="status"
        >
          {catalogueFailed
            ? "The catalogue could not be loaded. This page is showing the last results."
            : "Searching the catalogue."}
        </p>
      ) : null}
      {view.wall ? (
        <>
          <GameWall
            key={view.wall.key}
            title={view.wall.title}
            platformLabel={view.place}
            games={wallGames}
            resetKey={view.wall.key}
            backHref={view.wall.backHref}
            backLabel={view.wall.backLabel}
            emptyLabel={view.wall.emptyLabel}
            sections={wallSections}
            sortValue={genreSort ? view.query.sort : undefined}
            onSortChange={genreSort ? onSortChange : undefined}
            liveSearchLoading={loading}
            liveSearchShowSkeletons={showSkeletons}
            liveSearchSkeletonCount={hybridSearchSkeletonCount}
            liveSearchExpectedCount={hybridSearchExpectedCount}
            rovingSearchCards={rovingSearchCards}
            liveSearchStatus={showSkeletons ? liveSearchSearchingStatus() : null}
          />
        </>
      ) : (
        <>
          {featured ? (
            <Hero
              featuredGame={featured}
              featuredGames={view.heroGames}
              selectedPlatform={view.query.platform}
            />
          ) : null}
          {view.place &&
            (view.topGames.length > 0 ? (
              <GameRow
                title={`${view.place} Top Games`}
                platformLabel={view.place}
                games={view.topGames}
              />
            ) : (
              <p className="mx-auto mb-10 max-w-[1920px] px-4 text-sm text-muted sm:px-6 lg:px-8">
                No games in the catalogue match {view.place}.
              </p>
            ))}
          {view.exclusivePreview.length > 0 && view.place ? (
            <GameRow
              title={`${view.place} Exclusives`}
              platformLabel={view.place}
              games={view.exclusivePreview}
              titleHref={view.exclusiveHref}
            />
          ) : null}
          <GameRow title="Featured Games" games={view.continueGames} size="lg" />
          {view.genreRows.map((row) => (
            <GameRow key={row.key} title={row.label} games={row.games} titleHref={row.href} />
          ))}
        </>
      )}
    </main>
  );
}

function HomeMain({
  initialView,
  draftSearch,
  setDraftSearch,
  prepareSearch,
  igdbLiveEnabled,
}: {
  initialView: LibraryView;
  draftSearch: string;
  setDraftSearch: (search: string) => void;
  prepareSearch: boolean;
  igdbLiveEnabled: boolean;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const urlSearch = params.get("search") ?? params.get("q") ?? "";

  useEffect(() => {
    setDraftSearch(urlSearch);
  }, [urlSearch, setDraftSearch]);

  const { entries, ready } = useLibrary();
  const playingIds = useMemo(
    () =>
      Object.entries(entries)
        .filter(([, entry]) => entry.status === "playing")
        .map(([gameId]) => gameId),
    [entries],
  );
  const liveQuery = readHomeQuery({
    search: draftSearch,
    family: params.get("family"),
    platform: params.get("platform"),
    variant: params.get("variant"),
    genre: params.get("genre"),
    exclusives: params.get("exclusives"),
    sort: params.get("sort"),
  });
  const queryDirty = !sameHomeQuery(liveQuery, initialView.query);
  const libraryDirty = ready && playingIds.length > 0;
  const loadSearch = prepareSearch || queryDirty;
  const { catalogue, failed } = useBrowseCatalogue(loadSearch, loadSearch || libraryDirty);
  const searchReady = !queryDirty || catalogue?.termsById != null;
  // A search term in the URL must never render the default home hero while the
  // catalogue is still loading: show the results skeleton from the first
  // client render instead.
  const pendingSearchTerm = liveQuery.search.trim();
  const showSearchPending = queryDirty && !searchReady && pendingSearchTerm.length > 0;
  const pendingSearchView = buildPendingSearchView(initialView, pendingSearchTerm);
  pendingSearchView.query = liveQuery;
  const view =
    showSearchPending
      ? pendingSearchView
      : catalogue && searchReady && (queryDirty || libraryDirty)
        ? buildLibraryView(catalogue, liveQuery, ready ? playingIds : [])
        : initialView;

  const catalogueWallGames = view.wall?.games ?? [];
  const catalogueWallSections = view.wall?.sections;
  const hybridSearch = useIgdbLiveSearch(
    view.trimmedSearch,
    catalogueWallGames,
    catalogueWallSections,
    igdbLiveEnabled && Boolean(view.wall && view.searching),
  );
  const hybridSearchActive = view.searching && igdbLiveEnabled;
  const wallGames = hybridSearchActive
    ? hybridSearch.resultsReady
      ? hybridSearch.games
      : []
    : catalogueWallGames;
  const wallSections = hybridSearchActive
    ? hybridSearch.resultsReady
      ? hybridSearch.sections ?? catalogueWallSections
      : undefined
    : catalogueWallSections;
  const genreSort = Boolean(view.query.genre) && !view.searching && view.wall != null;
  const onSortChange = (sort: GenreSort) => {
    router.push(
      browseQuery({
        search: view.query.search,
        family: view.query.family,
        platform: view.query.platform,
        variant: view.query.variant,
        genre: view.query.genre,
        exclusives: view.query.exclusives,
        sort,
      }),
    );
  };

  return (
    <HomeMainBody
      view={view}
      queryDirty={queryDirty}
      catalogueFailed={failed}
      catalogueReady={Boolean(catalogue?.termsById)}
      genreSort={genreSort}
      onSortChange={onSortChange}
      wallGames={wallGames}
      wallSections={wallSections}
      hybridSearchLoading={hybridSearch.loading}
      hybridSearchShowSkeletons={hybridSearch.showSkeletons}
      hybridSearchSkeletonCount={searchWallSkeletonCount(hybridSearch.skeletonCount)}
      hybridSearchExpectedCount={
        hybridSearchActive && !hybridSearch.resultsReady
          ? searchWallSkeletonCount(hybridSearch.catalogueMatchCount)
          : undefined
      }
      searchPending={showSearchPending}
      rovingSearchCards={hybridSearchActive}
    />
  );
}

/**
 * Suspense fallback for the static home page. The prerendered HTML cannot know
 * the URL, so both variants are emitted and a pre-paint inline script (see
 * src/app/page.tsx) flags `html.gv-url-search` when ?search= / ?q= is present:
 * the results skeleton paints first and the default hero is never shown.
 */
function HomeSuspenseFallback({ initialView }: { initialView: LibraryView }) {
  const urlSearchPending = buildPendingSearchView(initialView, "");
  const urlSearchSkeletonCount = SEARCH_WALL_SKELETON_SSR_COUNT;
  return (
    <>
      <div className="gv-home-default-fallback">
        <HomeMainBody
          view={initialView}
          queryDirty={false}
          catalogueFailed={false}
          catalogueReady
          genreSort={false}
          onSortChange={() => {}}
          wallGames={initialView.wall?.games ?? []}
          wallSections={initialView.wall?.sections}
          hybridSearchLoading={false}
          hybridSearchShowSkeletons={false}
          hybridSearchSkeletonCount={8}
        />
      </div>
      <div className="gv-url-search-fallback">
        <HomeMainBody
          view={urlSearchPending}
          queryDirty
          catalogueFailed={false}
          catalogueReady={false}
          genreSort={false}
          onSortChange={() => {}}
          wallGames={[]}
          wallSections={undefined}
          hybridSearchLoading
          hybridSearchShowSkeletons
          hybridSearchSkeletonCount={urlSearchSkeletonCount}
          hybridSearchExpectedCount={urlSearchSkeletonCount}
          searchPending
        />
      </div>
    </>
  );
}

export default function HomeScreen({
  initialView,
  igdbLiveEnabled,
}: {
  initialView: LibraryView;
  igdbLiveEnabled: boolean;
}) {
  const [draftSearch, setDraftSearch] = useState(initialView.query.search);
  const [prepareSearch, setPrepareSearch] = useState(false);
  // "/" is static, so the server-passed prop is a build-time value; ask the
  // server at runtime whether live IGDB search is configured.
  const [liveIgdbEnabled, setLiveIgdbEnabled] = useState(igdbLiveEnabled);
  useEffect(() => {
    // Production builds with IGDB credentials already know it is enabled: no extra request.
    if (igdbLiveEnabled) return;
    let cancelled = false;
    fetch("/api/igdb/live-enabled")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { enabled?: boolean } | null) => {
        if (!cancelled && data?.enabled) setLiveIgdbEnabled(true);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [igdbLiveEnabled]);

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-accent focus:px-5 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      <Navbar
        searchQuery={draftSearch}
        onSearch={setDraftSearch}
        onSearchPrepare={() => setPrepareSearch(true)}
      />

      <Suspense fallback={<HomeSuspenseFallback initialView={initialView} />}>
        <HomeMain
          initialView={initialView}
          draftSearch={draftSearch}
          setDraftSearch={setDraftSearch}
          prepareSearch={prepareSearch}
          igdbLiveEnabled={liveIgdbEnabled}
        />
      </Suspense>

      <footer className="mt-12 border-t border-white/5 px-4 py-6 text-center text-sm text-muted sm:mt-16 sm:py-8">
        <p className="px-2 text-xs opacity-60 sm:text-sm">Built with Next.js + Tailwind CSS</p>
      </footer>
    </div>
  );
}
