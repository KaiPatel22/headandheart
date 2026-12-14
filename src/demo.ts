import { createContext, useContext } from "react";
import type { Id } from "../convex/_generated/dataModel";
import { DEFAULT_PROFILE_VISIBILITY, type WorkspaceData } from "./types";

const DAY_MS = 86_400_000;

function makeDemoPoster(title: string, bg1: string, bg2: string): string {
  const safe = title.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${bg1}"/><stop offset="100%" stop-color="${bg2}"/></linearGradient></defs><rect width="200" height="300" fill="url(#g)"/><rect x="14" y="14" width="172" height="272" rx="8" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="2"/><text x="100" y="155" text-anchor="middle" fill="#fff" font-family="sans-serif" font-size="20" font-weight="600">${safe}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function createInitialDemoWorkspace(): WorkspaceData {
  const now = Date.now();
  return {
    userId: "demo_user",
    settings: {
      ratingSystem: "head_heart",
      colorTheme: "rose",
      displayName: "Alex Rivera",
      bio: "Pocket media journaler — sci-fi films, cozy mysteries, and indie games.",
      profileVisibility: { ...DEFAULT_PROFILE_VISIBILITY },
    },
    library: [
      {
        _id: "demo_m1" as Id<"mediaEntries">,
        title: "Past Lives",
        type: "movie",
        headRating: 5,
        heartRating: 5,
        ratingSystem: "head_heart",
        dateWatched: now - 2 * DAY_MS,
        creator: "Celine Song",
        notes: "Quietly devastating. The final scene says everything without a word.",
        posterUrl: makeDemoPoster("Past Lives", "#3b4c7a", "#d98ca3"),
        isFavorite: true,
      },
      {
        _id: "demo_m2" as Id<"mediaEntries">,
        title: "Spirited Away",
        type: "movie",
        headRating: 5,
        heartRating: 5,
        ratingSystem: "head_heart",
        dateWatched: now - 9 * DAY_MS,
        creator: "Hayao Miyazaki",
        notes: "Every frame feels hand-painted with nostalgia and wonder.",
        posterUrl: makeDemoPoster("Spirited Away", "#264d59", "#d46c4e"),
        isFavorite: true,
      },
      {
        _id: "demo_m3" as Id<"mediaEntries">,
        title: "Parasite",
        type: "movie",
        headRating: 5,
        heartRating: 4,
        ratingSystem: "head_heart",
        dateWatched: now - 16 * DAY_MS,
        creator: "Bong Joon-ho",
        notes: "Razor-sharp pacing and unforgettable visual storytelling.",
        posterUrl: makeDemoPoster("Parasite", "#26332c", "#7c9473"),
        isFavorite: true,
      },
      {
        _id: "demo_m4" as Id<"mediaEntries">,
        title: "Dune: Part Two",
        type: "movie",
        headRating: 4,
        heartRating: 4,
        ratingSystem: "head_heart",
        dateWatched: now - 28 * DAY_MS,
        creator: "Denis Villeneuve",
        notes: "Massive scale and sound design.",
        posterUrl: makeDemoPoster("Dune: Part Two", "#704224", "#d99b52"),
        isFavorite: false,
      },
      {
        _id: "demo_m5" as Id<"mediaEntries">,
        title: "The Last Viking",
        type: "movie",
        headRating: 4,
        heartRating: 3,
        ratingSystem: "head_heart",
        dateWatched: now - 45 * DAY_MS,
        creator: "Anders Thomas Jensen",
        notes: "Sharp dark humour with unexpected depth.",
        posterUrl: makeDemoPoster("The Last Viking", "#2b2d42", "#8d99ae"),
        isFavorite: false,
      },
      {
        _id: "demo_b1" as Id<"mediaEntries">,
        title: "Piranesi",
        type: "book",
        headRating: 5,
        heartRating: 5,
        ratingSystem: "head_heart",
        dateWatched: now - 5 * DAY_MS,
        creator: "Susanna Clarke",
        notes: "Labyrinthine and deeply comforting.",
        posterUrl: makeDemoPoster("Piranesi", "#2c3e50", "#8fb3c9"),
        isFavorite: true,
      },
      {
        _id: "demo_t1" as Id<"mediaEntries">,
        title: "The Good Place",
        type: "tvshow",
        headRating: 4,
        heartRating: 5,
        ratingSystem: "head_heart",
        dateWatched: now - 2 * DAY_MS,
        creator: "Michael Schur",
        notes: "Warm, hilarious, and genuinely philosophical.",
        posterUrl: makeDemoPoster("The Good Place", "#2e7d6f", "#f2c14e"),
      },
      {
        _id: "demo_g1" as Id<"mediaEntries">,
        title: "Outer Wilds",
        type: "videogame",
        headRating: 5,
        heartRating: 5,
        ratingSystem: "head_heart",
        dateWatched: now - 63 * DAY_MS,
        creator: "Mobius Digital",
        notes: "Curiosity-driven exploration at its absolute peak.",
        posterUrl: makeDemoPoster("Outer Wilds", "#141e30", "#e67e22"),
        isFavorite: true,
      },
      {
        _id: "demo_bg1" as Id<"mediaEntries">,
        title: "Wingspan",
        type: "boardgame",
        headRating: 4,
        heartRating: 4,
        ratingSystem: "head_heart",
        dateWatched: now - 90 * DAY_MS,
        creator: "Elizabeth Hargrave",
        notes: "Relaxing engine-builder for Sunday afternoons.",
        posterUrl: makeDemoPoster("Wingspan", "#3a5a40", "#a3b18a"),
      },
      {
        _id: "demo_b2" as Id<"mediaEntries">,
        title: "Project Hail Mary",
        type: "book",
        headRating: 4,
        heartRating: 5,
        ratingSystem: "head_heart",
        dateWatched: now - 120 * DAY_MS,
        creator: "Andy Weir",
        notes: "Pure problem-solving joy.",
        posterUrl: makeDemoPoster("Project Hail Mary", "#1d263b", "#d97757"),
      },
    ],
    currently: [
      {
        _id: "demo_c1" as Id<"currentlyItems">,
        title: "The Left Hand of Darkness",
        type: "book",
        dateStarted: now - 7 * DAY_MS,
        progress: 142,
        totalPages: 304,
        creator: "Ursula K. Le Guin",
        notes: "The Gobrin Ice chapters are incredible.",
        posterUrl: makeDemoPoster("Left Hand of Darkness", "#1f3a52", "#a9c6de"),
      },
    ],
    wishlist: [
      {
        _id: "demo_w1" as Id<"wishlistItems">,
        title: "Severance",
        type: "tvshow",
        dateAdded: now - 12 * DAY_MS,
        creator: "Dan Erickson",
        posterUrl: makeDemoPoster("Severance", "#1b2a2f", "#5e8b7e"),
      },
    ],
  };
}

export interface DemoContextValue {
  isDemo: boolean;
  updateDemo: (updater: (prev: WorkspaceData) => WorkspaceData) => void;
}

export const DemoContext = createContext<DemoContextValue>({
  isDemo: false,
  updateDemo: () => {},
});

export function useDemo() {
  return useContext(DemoContext);
}
