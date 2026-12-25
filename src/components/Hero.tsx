"use client";

import Image from "next/image";
import Link from "next/link";
import type { CatalogueCard } from "@/data/catalogue-card";
import { formatRating } from "@/data/format-rating";
import { listedSystemNames, type Platform } from "@/data/platforms";
import { PlatformName } from "./platform-icons";
import { useState } from "react";

interface HeroProps {
  featuredGame?: CatalogueCard | null;
  featuredGames?: CatalogueCard[];
  selectedPlatform?: Platform | null;
}

function getHighQualityCoverUrl(url: string) {
  return url.includes("images.igdb.com/igdb/image/upload/")
    ? url.replace(/\/t_[^/]+\//, "/t_cover_big_2x/")
    : url;
}

export default function Hero({
  featuredGame,
  featuredGames = [],
  selectedPlatform: _selectedPlatform,
}: HeroProps) {
  const availableGames = featuredGames.length > 0 ? featuredGames : featuredGame ? [featuredGame] : [];
  const [selectedIndex, setSelectedIndex] = useState(0);
  const featured = availableGames[Math.min(selectedIndex, Math.max(availableGames.length - 1, 0))];
  const coverUrl = featured?.cover?.url ? getHighQualityCoverUrl(featured.cover.url) : undefined;
  const ratingText = featured ? formatRating(featured.rating) : "";
  if (!featured) return null;
  
  // Get primary platform for theming (use selected platform or first platform of the game)
  void _selectedPlatform;

  return (
    <section className="relative mb-10 overflow-x-clip">
      {/* Background blur of cover */}
      <div className="absolute inset-0" aria-hidden="true">
        <div className="absolute inset-0 bg-gradient-to-r from-background via-background/80 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-background/40" />
        <div className="relative h-full w-full overflow-hidden">
          {coverUrl && (
            <Image
              src={coverUrl}
              alt=""
              fill
              className="object-cover opacity-30 blur-2xl scale-110"
              sizes="256px"
              loading="lazy"
            />
          )}
        </div>
      </div>

      <div className="gv-layout-container relative grid grid-cols-1 gap-6 py-6 sm:py-[30px] lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-end lg:gap-8 lg:py-12 xl:gap-10 min-[1921px]:mx-auto min-[1921px]:max-w-[1680px] min-[1921px]:gap-6">
        {/* Cover art — centered on mobile, side on desktop */}
      <Link
        href={`/game/${featured.id}`}
        prefetch={false}
        aria-label={`Open ${featured.title} details`}
        className="group relative mx-auto block aspect-[3/4] w-full max-w-[min(100%,22.5rem)] justify-self-center overflow-hidden rounded-xl border-2 border-foreground/15 shadow-2xl transition hover:border-accent focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent dark:border-white sm:max-w-[26rem] lg:mx-0 lg:h-[min(564px,calc(100dvh-10rem))] lg:w-auto lg:max-h-[564px] lg:max-w-[min(100%,calc(564px*3/4))] lg:justify-self-start lg:self-end"
      >
        {coverUrl && (
          <Image
            src={coverUrl}
            alt={featured.title}
            fill
            className="object-cover transition-transform duration-300 group-hover:scale-105"
            sizes="(max-width: 1024px) 80vw, 75vw"
            priority
          />
        )}
      </Link>

        {/* Info */}
        <div className="relative z-10 flex min-w-0 flex-col gap-3 text-center lg:text-left">
          <p className="text-sm font-semibold uppercase tracking-wider text-muted-strong">
            Featured Game
          </p>
          <h1 className="break-words text-2xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
            {featured.title}
          </h1>
          <div className="flex min-w-0 flex-wrap items-center justify-center gap-3 text-sm text-muted-strong lg:justify-start">
            <span>{featured.releaseYear}</span>
            {ratingText ? (
              <>
                <span aria-hidden="true">•</span>
                <span aria-label={`Rating ${ratingText} out of 100`}>
                  <span className="text-yellow-500 dark:text-yellow-400" aria-hidden="true">
                    ★{" "}
                  </span>
                  <span className="text-muted-strong dark:text-yellow-400">{ratingText}</span>
                </span>
              </>
            ) : null}
            <span aria-hidden="true">•</span>
            <div className="flex min-w-0 max-w-full flex-wrap justify-center gap-1.5 lg:justify-start">
              {listedSystemNames(featured).slice(0, 4).map((name) => (
                <span
                  key={name}
                  className="rounded border border-foreground/20 bg-foreground/5 px-2 py-0.5 text-xs text-foreground dark:border-white/15 dark:bg-white/10"
                >
                  <PlatformName name={name} iconClassName="h-4 w-4" className="gap-1" />
                </span>
              ))}
            </div>
          </div>

          <div className="mt-4 flex flex-wrap justify-center gap-3 lg:justify-start">
            <Link
              href={`/game/${featured.id}`}
              prefetch={false}
              className="inline-flex items-center rounded-full border border-foreground/20 bg-foreground/5 px-6 py-2.5 text-sm font-medium text-foreground transition hover:bg-foreground/10 focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent dark:border-white/20 dark:bg-white/5 dark:hover:bg-white/10"
            >
              Details
            </Link>
          </div>

          {availableGames.length > 1 && (
            <div className="mt-4 flex max-w-full flex-wrap items-center justify-center gap-2 lg:justify-start" aria-label="Featured title selector">
              <button
                type="button"
                onClick={() => setSelectedIndex((index) => (index - 1 + availableGames.length) % availableGames.length)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-card/80 text-muted transition hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                aria-label="Previous featured title"
              >
                <span aria-hidden="true">←</span>
              </button>
              <div className="flex items-center gap-0 px-1 py-1">
                {availableGames.map((game, index) => (
                  <button
                    key={game.id}
                    type="button"
                    onClick={() => setSelectedIndex(index)}
                    aria-label={`Show featured title ${index + 1}: ${game.title}`}
                    aria-current={index === selectedIndex ? "true" : undefined}
                    className="group flex h-11 w-11 items-center justify-center rounded-full transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                  >
                    <span
                      aria-hidden="true"
                      className={`h-2.5 w-2.5 rounded-full transition ${
                        index === selectedIndex
                          ? "scale-125 bg-accent"
                          : "bg-foreground/60 group-hover:bg-foreground/85"
                      }`}
                    />
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setSelectedIndex((index) => (index + 1) % availableGames.length)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-card/80 text-muted transition hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                aria-label="Next featured title"
              >
                <span aria-hidden="true">→</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}