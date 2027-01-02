"use client";

import { useEffect, useState } from "react";
import {
  createBrowseCatalogue,
  registerCloudStreamingCatalogue,
  registerPlayAnywhereCatalogue,
  type BrowseCatalogue,
  type BrowseIndexFile,
  type SearchIndexFile,
} from "./library-view";

let browseRequest: Promise<BrowseIndexFile> | null = null;
let searchRequest: Promise<SearchIndexFile> | null = null;
let cloudStreamingRequest: Promise<unknown> | null = null;
let playAnywhereRequest: Promise<unknown> | null = null;

function fetchJson<T>(url: string): Promise<T> {
  return fetch(url).then(async (response) => {
    if (!response.ok) throw new Error(`Catalogue request failed (${response.status}).`);
    return response.json() as Promise<T>;
  });
}

function loadBrowseFile() {
  if (!browseRequest) {
    browseRequest = fetchJson<BrowseIndexFile>("/catalog/browse-index.json");
    browseRequest.catch(() => {
      browseRequest = null;
    });
  }
  return browseRequest;
}

function loadSearchFile() {
  if (!searchRequest) {
    searchRequest = fetchJson<SearchIndexFile>("/catalog/search-index.json");
    searchRequest.catch(() => {
      searchRequest = null;
    });
  }
  return searchRequest;
}

// Badge data is auxiliary: each file registers itself once fetched, a failed
// request is cleared so a later load retries, and the catalogue still resolves.
function loadCloudStreamingFile() {
  if (!cloudStreamingRequest) {
    const request = fetchJson<unknown>("/catalog/cloud-streaming.json").then((raw) => {
      registerCloudStreamingCatalogue(raw);
      return raw;
    });
    request.catch(() => {
      cloudStreamingRequest = null;
    });
    cloudStreamingRequest = request;
  }
  return cloudStreamingRequest;
}

function loadPlayAnywhereFile() {
  if (!playAnywhereRequest) {
    const request = fetchJson<unknown>("/catalog/play-anywhere.json").then((raw) => {
      registerPlayAnywhereCatalogue(raw);
      return raw;
    });
    request.catch(() => {
      playAnywhereRequest = null;
    });
    playAnywhereRequest = request;
  }
  return playAnywhereRequest;
}

export function loadBrowseCatalogue(withSearch: boolean, withBadges = true) {
  const browse = loadBrowseFile();
  const search = withSearch ? loadSearchFile() : Promise.resolve(null);
  const badges = withBadges
    ? Promise.all([
        loadCloudStreamingFile().catch(() => {}),
        loadPlayAnywhereFile().catch(() => {}),
      ])
    : Promise.resolve(null);
  return Promise.all([browse, search, badges]).then(([browseFile, searchFile]) =>
    createBrowseCatalogue(browseFile, searchFile),
  );
}

export function useBrowseCatalogue(withSearch: boolean, enabled = true, withBadges = true) {
  const [catalogue, setCatalogue] = useState<BrowseCatalogue | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    loadBrowseCatalogue(withSearch, withBadges).then(
      (value) => {
        if (!active) return;
        setCatalogue(value);
        setFailed(false);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [withSearch, enabled, withBadges]);

  return { catalogue, failed };
}
