import { useMemo, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import {
  DEFAULT_PROFILE_VISIBILITY,
  computeJournalStats,
  friendlyType,
  getNormalizedScore,
  isHeadHeartEntry,
  resizeAvatarFile,
  type MediaEntry,
  type MediaType,
  type ProfileVisibility,
  type UserSettings,
} from "./types";
import {
  ContributionGraph,
  MediaScatterPlot,
  Section,
  StatCard,
  TasteGalaxy,
} from "./Stats";
import { useDemo } from "./demo";

interface ProfilePageProps {
  entries: MediaEntry[];
  settings: UserSettings;
  onBack: () => void;
  onToast: (msg: string) => void;
}

type ActivitySort =
  | "dateNewest"
  | "dateOldest"
  | "ratingDesc"
  | "ratingAsc"
  | "alphaAZ"
  | "alphaZA";

const ACTIVITY_TYPE_TABS: { value: "all" | MediaType; label: string }[] = [
  { value: "all", label: "All" },
  { value: "movie", label: "Movies" },
  { value: "tvshow", label: "TV" },
  { value: "book", label: "Books" },
  { value: "videogame", label: "Games" },
  { value: "boardgame", label: "Board" },
];

function mediaShortLabel(type: MediaType): string {
  switch (type) {
    case "movie":
      return "Movie";
    case "tvshow":
      return "TV";
    case "book":
      return "Book";
    case "videogame":
      return "Game";
    case "boardgame":
      return "Board";
  }
}

function mediaFallbackEmoji(type: MediaType): string {
  switch (type) {
    case "movie":
      return "🎬";
    case "tvshow":
      return "📺";
    case "book":
      return "📖";
    case "videogame":
      return "🎮";
    case "boardgame":
      return "🎲";
  }
}

function CompactPosterRating({ entry }: { entry: MediaEntry }) {
  const score = getNormalizedScore(entry);
  const sys =
    entry.ratingSystem ??
    (entry.headRating != null && entry.heartRating != null ? "head_heart" : undefined);

  if (score === null) {
    return (
      <span className="lb-rating-row">
        <span className="opacity-40">—</span>
        {entry.isFavorite && <span className="lb-fav-star" title="Favourite">★</span>}
      </span>
    );
  }

  if (sys === "thumbs" && entry.rating != null) {
    return (
      <span className="lb-rating-row" title={entry.rating === 1 ? "Liked" : "Disliked"}>
        <span>{entry.rating === 1 ? "👍" : "👎"}</span>
        {entry.isFavorite && <span className="lb-fav-star" title="Favourite">★</span>}
      </span>
    );
  }

  if (sys === "score_10" && entry.rating != null) {
    return (
      <span className="lb-rating-row" title={`${entry.rating}/10`}>
        <span>{entry.rating}/10</span>
        {entry.isFavorite && <span className="lb-fav-star" title="Favourite">★</span>}
      </span>
    );
  }

  // For stars_5 and head_heart, display compact Letterboxd-style stars (with ½) + numeric tooltip
  const roundedHalf = Math.round(score * 2) / 2;
  const fullStars = Math.floor(roundedHalf);
  const hasHalf = roundedHalf - fullStars === 0.5;
  const tooltip =
    sys === "head_heart" && entry.headRating != null && entry.heartRating != null
      ? `Head ${entry.headRating} · Heart ${entry.heartRating} (${score.toFixed(1)}/5)`
      : `${score.toFixed(1)}/5`;

  return (
    <span className="lb-rating-row" title={tooltip}>
      <span className="lb-stars" aria-label={tooltip}>
        {"★".repeat(fullStars)}
        {hasHalf ? "½" : ""}
      </span>
      {sys === "head_heart" && (
        <span className="lb-score-num">{score.toFixed(1)}</span>
      )}
      {entry.isFavorite && <span className="lb-fav-star" title="Favourite">★</span>}
    </span>
  );
}

export default function ProfilePage({ entries, settings, onBack, onToast }: ProfilePageProps) {
  const { isDemo, updateDemo } = useDemo();
  const generateUploadUrl = useMutation(api.users.generateUploadUrl);
  const updateUserProfile = useMutation(api.users.updateUserProfile);

  const initialVisibility: ProfileVisibility =
    settings.profileVisibility ?? DEFAULT_PROFILE_VISIBILITY;

  const [editing, setEditing] = useState(!settings.displayName);
  const [activityOpen, setActivityOpen] = useState(false);
  const [activityTypeFilter, setActivityTypeFilter] = useState<"all" | MediaType>("all");
  const [activitySort, setActivitySort] = useState<ActivitySort>("dateNewest");
  const [selectedEntry, setSelectedEntry] = useState<MediaEntry | null>(null);

  const [displayName, setDisplayName] = useState(settings.displayName ?? "");
  const [bio, setBio] = useState(settings.bio ?? "");
  const [avatarPreview, setAvatarPreview] = useState<string | undefined>(settings.avatarUrl);
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);
  const [clearAvatar, setClearAvatar] = useState(false);
  const [visibility, setVisibility] = useState<ProfileVisibility>(initialVisibility);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stats = useMemo(() => computeJournalStats(entries), [entries]);
  const hhEntries = entries.filter(isHeadHeartEntry);

  const topMovies = entries
    .filter((entry) => entry.type === "movie" && entry.isFavorite === true)
    .map((entry) => ({ entry, score: getNormalizedScore(entry) }))
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || b.entry.dateWatched - a.entry.dateWatched)
    .slice(0, 5);

  const recentActivity = useMemo(
    () => [...entries].sort((a, b) => b.dateWatched - a.dateWatched).slice(0, 5),
    [entries]
  );

  const filteredActivity = useMemo(() => {
    const subset =
      activityTypeFilter === "all"
        ? entries
        : entries.filter((e) => e.type === activityTypeFilter);

    return [...subset].sort((a, b) => {
      if (activitySort === "dateNewest") return b.dateWatched - a.dateWatched;
      if (activitySort === "dateOldest") return a.dateWatched - b.dateWatched;
      if (activitySort === "alphaAZ") return a.title.localeCompare(b.title);
      if (activitySort === "alphaZA") return b.title.localeCompare(a.title);
      const sa = getNormalizedScore(a);
      const sb = getNormalizedScore(b);
      if (activitySort === "ratingDesc") {
        if (sa === null && sb === null) return b.dateWatched - a.dateWatched;
        if (sa === null) return 1;
        if (sb === null) return -1;
        return sb - sa || b.dateWatched - a.dateWatched;
      }
      // ratingAsc
      if (sa === null && sb === null) return b.dateWatched - a.dateWatched;
      if (sa === null) return 1;
      if (sb === null) return -1;
      return sa - sb || b.dateWatched - a.dateWatched;
    });
  }, [entries, activityTypeFilter, activitySort]);

  const typeCounts = useMemo(() => {
    const counts: Record<"all" | MediaType, number> = {
      all: entries.length,
      movie: 0,
      book: 0,
      tvshow: 0,
      videogame: 0,
      boardgame: 0,
    };
    entries.forEach((e) => {
      counts[e.type]++;
    });
    return counts;
  }, [entries]);

  const handleAvatarChange = async (file: File | null) => {
    if (!file) return;
    try {
      const { blob, dataUrl } = await resizeAvatarFile(file, 256);
      setPendingBlob(blob);
      setAvatarPreview(dataUrl);
      setClearAvatar(false);
      setError(null);
    } catch {
      setError("Could not process that image. Please try another file.");
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setError("Name is required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (isDemo) {
        updateDemo((prev) => ({
          ...prev,
          settings: {
            ...prev.settings,
            displayName: trimmedName,
            bio: bio.trim() || undefined,
            avatarUrl: clearAvatar ? undefined : (avatarPreview ?? prev.settings.avatarUrl),
            profileVisibility: visibility,
          },
        }));
        setPendingBlob(null);
        setClearAvatar(false);
        setEditing(false);
        onToast("Profile updated.");
        return;
      }

      let avatarStorageId: Id<"_storage"> | undefined;
      if (pendingBlob) {
        const uploadUrl = await generateUploadUrl({});
        const res = await fetch(uploadUrl, {
          method: "POST",
          headers: { "Content-Type": pendingBlob.type || "image/jpeg" },
          body: pendingBlob,
        });
        if (!res.ok) throw new Error("Upload failed");
        const json = (await res.json()) as { storageId: Id<"_storage"> };
        avatarStorageId = json.storageId;
      }

      await updateUserProfile({
        displayName: trimmedName,
        bio: bio.trim(),
        avatarStorageId,
        clearAvatar: clearAvatar && !avatarStorageId ? true : undefined,
        profileVisibility: visibility,
      });

      setPendingBlob(null);
      setClearAvatar(false);
      setEditing(false);
      onToast("Profile updated.");
    } catch (err) {
      console.error("Failed to save profile:", err);
      setError("Failed to save profile. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const startEdit = () => {
    setDisplayName(settings.displayName ?? "");
    setBio(settings.bio ?? "");
    setAvatarPreview(settings.avatarUrl);
    setPendingBlob(null);
    setClearAvatar(false);
    setVisibility(settings.profileVisibility ?? DEFAULT_PROFILE_VISIBILITY);
    setError(null);
    setEditing(true);
  };

  const activeVisibility = editing
    ? visibility
    : (settings.profileVisibility ?? DEFAULT_PROFILE_VISIBILITY);

  const initials = (settings.displayName || "?")
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  if (activityOpen) {
    return (
      <div className="flex flex-col gap-4 pb-12">
        <section className="page-sheet">
          {/* Letterboxd-style top navigation header */}
          <div className="lb-header-bar">
            <button
              type="button"
              className="lb-back-btn"
              onClick={() => setActivityOpen(false)}
            >
              ‹ {settings.displayName || "Profile"}
            </button>
            <h1 className="lb-header-title">
              {activityTypeFilter === "all"
                ? "All Activity"
                : ACTIVITY_TYPE_TABS.find((t) => t.value === activityTypeFilter)?.label ?? "Activity"}
            </h1>
            <select
              className="select lb-sort-select"
              aria-label="Sort activity"
              value={activitySort}
              onChange={(e) => setActivitySort(e.target.value as ActivitySort)}
            >
              <option value="dateNewest">Date: Newest</option>
              <option value="dateOldest">Date: Oldest</option>
              <option value="ratingDesc">Rating: Highest → Lowest</option>
              <option value="ratingAsc">Rating: Lowest → Highest</option>
              <option value="alphaAZ">Title: A → Z</option>
              <option value="alphaZA">Title: Z → A</option>
            </select>
          </div>

          {/* Media type filter bar */}
          <div className="lb-type-bar" role="tablist" aria-label="Filter by media type">
            {ACTIVITY_TYPE_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={activityTypeFilter === tab.value}
                className={`lb-type-pill ${activityTypeFilter === tab.value ? "active" : ""}`}
                onClick={() => setActivityTypeFilter(tab.value)}
              >
                <span>{tab.label}</span>
                <span className="lb-type-count">{typeCounts[tab.value]}</span>
              </button>
            ))}
          </div>

          {/* Letterboxd-style 4-column poster grid */}
          {filteredActivity.length === 0 ? (
            <p className="margin-note py-8 text-center">No entries in this category yet.</p>
          ) : (
            <div className="lb-poster-grid">
              {filteredActivity.map((entry) => (
                <button
                  key={entry._id}
                  type="button"
                  className="lb-poster-tile"
                  onClick={() => setSelectedEntry(entry)}
                  title={entry.title}
                >
                  <div className="lb-poster-frame">
                    {entry.posterUrl ? (
                      <img
                        src={entry.posterUrl}
                        alt={entry.title}
                        className="lb-poster-img"
                        loading="lazy"
                      />
                    ) : (
                      <div className="lb-poster-fallback">
                        <span className="text-2xl" aria-hidden="true">
                          {mediaFallbackEmoji(entry.type)}
                        </span>
                        <span className="lb-poster-fallback-title">{entry.title}</span>
                      </div>
                    )}
                    <span className={`lb-type-badge type-${entry.type}`}>
                      <span className="lb-type-dot" aria-hidden="true" />
                      {mediaShortLabel(entry.type)}
                    </span>
                  </div>
                  <CompactPosterRating entry={entry} />
                </button>
              ))}
            </div>
          )}
        </section>

        {selectedEntry && (
          <div className="modal-overlay" onClick={() => setSelectedEntry(null)}>
            <div className="modal-content" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header">
                <h2 className="truncate">{selectedEntry.title}</h2>
                <button
                  type="button"
                  className="icon-close-btn"
                  onClick={() => setSelectedEntry(null)}
                  aria-label="Close"
                >
                  ✕
                </button>
              </div>
              <div className="flex gap-4 items-start">
                {selectedEntry.posterUrl && (
                  <img
                    src={selectedEntry.posterUrl}
                    alt={selectedEntry.title}
                    className="w-24 rounded-lg border shrink-0"
                    style={{ aspectRatio: "2 / 3", objectFit: "cover", borderColor: "var(--app-border)" }}
                  />
                )}
                <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                  <p className="text-sm opacity-75 capitalize">
                    {friendlyType(selectedEntry.type)}
                    {selectedEntry.creator ? ` · ${selectedEntry.creator}` : ""}
                  </p>
                  <div className="text-base">
                    <CompactPosterRating entry={selectedEntry} />
                  </div>
                  {selectedEntry.headRating != null && selectedEntry.heartRating != null && (
                    <p className="text-xs opacity-70">
                      Head {selectedEntry.headRating}/5 · Heart {selectedEntry.heartRating}/5
                    </p>
                  )}
                  <p className="text-xs opacity-60">
                    Logged {new Date(selectedEntry.dateWatched).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </p>
                  {selectedEntry.notes && (
                    <p className="entry-note mt-2">{selectedEntry.notes}</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 pb-12">
      <section className="page-sheet profile-header-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-4xl">Profile</h1>
          <div className="flex items-center gap-2">
            {!editing && (
              <button type="button" onClick={startEdit} className="btn btn-primary btn-sm">
                Edit profile
              </button>
            )}
            <button type="button" onClick={onBack} className="btn btn-ghost btn-sm">
              ← Back
            </button>
          </div>
        </div>

        {!editing ? (
          <div className="profile-header-top">
            {settings.avatarUrl ? (
              <img src={settings.avatarUrl} alt={settings.displayName ?? "Profile"} className="profile-avatar-lg" />
            ) : (
              <div className="profile-avatar-placeholder" aria-hidden="true">
                {initials}
              </div>
            )}
            <div className="min-w-0 flex-1 mt-3 sm:mt-0">
              <h2 className="text-2xl">{settings.displayName || "Set up your name"}</h2>
              <p className="margin-note mt-1 whitespace-pre-line">
                {settings.bio || "No bio yet. Click Edit profile to add one."}
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSave(e)} className="flex flex-col gap-4">
            <div className="avatar-upload-row">
              {avatarPreview ? (
                <img src={avatarPreview} alt="Avatar preview" className="avatar-preview-sm" />
              ) : (
                <div className="profile-avatar-placeholder" style={{ width: "3rem", height: "3rem", fontSize: "1.2rem" }}>
                  {initials}
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <label className="btn btn-ghost btn-sm cursor-pointer">
                  <span>{avatarPreview ? "Change photo" : "Upload photo"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleAvatarChange(e.target.files?.[0] ?? null)}
                  />
                </label>
                {avatarPreview && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setAvatarPreview(undefined);
                      setPendingBlob(null);
                      setClearAvatar(true);
                    }}
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="block text-xs opacity-75 mb-1">Name *</label>
              <input
                type="text"
                className="input w-full"
                placeholder="Your name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="block text-xs opacity-75 mb-1">Bio</label>
              <textarea
                className="input w-full resize-none"
                rows={3}
                placeholder="A short bio about what you love to watch, read, or play…"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-xs opacity-75 mb-2">Show on profile</label>
              <div className="profile-toggle-grid">
                <label className="profile-toggle-item">
                  <span>Top 5 movies</span>
                  <input
                    type="checkbox"
                    checked={visibility.showTopMovies}
                    onChange={(e) =>
                      setVisibility((v) => ({ ...v, showTopMovies: e.target.checked }))
                    }
                  />
                </label>
                <label className="profile-toggle-item">
                  <span>Journal stats</span>
                  <input
                    type="checkbox"
                    checked={visibility.showJournalStats}
                    onChange={(e) =>
                      setVisibility((v) => ({ ...v, showJournalStats: e.target.checked }))
                    }
                  />
                </label>
                <label className="profile-toggle-item">
                  <span>Contribution graph</span>
                  <input
                    type="checkbox"
                    checked={visibility.showContributionGraph}
                    onChange={(e) =>
                      setVisibility((v) => ({ ...v, showContributionGraph: e.target.checked }))
                    }
                  />
                </label>
                <label className="profile-toggle-item">
                  <span>Heatmap &amp; scatter graph</span>
                  <input
                    type="checkbox"
                    checked={visibility.showHeatmapAndScatter}
                    onChange={(e) =>
                      setVisibility((v) => ({ ...v, showHeatmapAndScatter: e.target.checked }))
                    }
                  />
                </label>
              </div>
            </div>

            {error && <div className="error-banner">{error}</div>}

            <div className="flex justify-end gap-2">
              {settings.displayName && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setEditing(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
              )}
              <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                {saving ? "Saving…" : "Save profile"}
              </button>
            </div>
          </form>
        )}
      </section>

      {activeVisibility.showTopMovies && (
        <Section title="Top 5 Movies">
          {topMovies.length === 0 ? (
            <p className="margin-note">
              No favourite movies yet. Mark movies as favourite in your journal to feature up to 5 here.
            </p>
          ) : (
            <div className="top-movies-row">
              {topMovies.map(({ entry, score }, index) => (
                <div className="top-movie-card" key={entry._id}>
                  <div className="top-movie-poster-wrap">
                    {entry.posterUrl ? (
                      <img src={entry.posterUrl} alt={entry.title} className="top-movie-poster" />
                    ) : (
                      <div className="top-movie-poster-fallback" aria-hidden="true">
                        <span>🎬</span>
                      </div>
                    )}
                    <span className="top-movie-rank">{index + 1}</span>
                  </div>
                  <p className="top-movie-title" title={entry.title}>
                    {entry.title}
                  </p>
                  {score !== null && (
                    <span className="top-movie-score">{score.toFixed(1)}</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </Section>
      )}

      {activeVisibility.showJournalStats && (
        <Section title="Journal Stats">
          <div className="stats-grid">
            <StatCard label="Finished" value={stats.total.toString()} detail="entries" />
            <StatCard
              label="Average"
              value={stats.ratedCount > 0 ? stats.averageRating.toFixed(1) : "—"}
              detail={stats.ratedCount > 0 ? `across ${stats.ratedCount} rated` : "no ratings yet"}
            />
            <StatCard label="Top type" value={stats.topTypeLabel} detail={`${stats.topTypeCount} logged`} />
            <StatCard label="Streak" value={`${stats.currentStreak}`} detail="weeks" />
          </div>
        </Section>
      )}

      {activeVisibility.showContributionGraph && (
        <Section title="Activity">
          <ContributionGraph entries={entries} />
        </Section>
      )}

      {activeVisibility.showHeatmapAndScatter && (
        <Section title="Heatmap &amp; Scatter">
          {hhEntries.length === 0 ? (
            <p className="margin-note">Log a Head &amp; Heart rating to see your heatmap and scatter graph.</p>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-[auto_minmax(0,1fr)] gap-8 items-center">
              <div className="flex justify-center pl-4 pb-4">
                <TasteGalaxy entries={hhEntries} />
              </div>
              <MediaScatterPlot entries={hhEntries} />
            </div>
          )}
        </Section>
      )}

      {/* Recent Activity at the bottom of the Profile page */}
      <section className="page-sheet almanac-section">
        <div className="flex items-baseline justify-between gap-3 mb-4">
          <h2 className="stats-section-title" style={{ marginBottom: 0 }}>
            Recent Activity
          </h2>
          <button
            type="button"
            className="see-all-activity-btn"
            onClick={() => {
              setActivityTypeFilter("all");
              setActivityOpen(true);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            <span>See all activity</span>
            <span aria-hidden="true">→</span>
          </button>
        </div>

        {recentActivity.length === 0 ? (
          <p className="margin-note">No activity logged yet.</p>
        ) : (
          <div className="top-movies-row">
            {recentActivity.map((entry) => (
              <button
                type="button"
                className="top-movie-card lb-recent-btn"
                key={entry._id}
                onClick={() => setSelectedEntry(entry)}
                title={entry.title}
              >
                <div className="top-movie-poster-wrap">
                  {entry.posterUrl ? (
                    <img src={entry.posterUrl} alt={entry.title} className="top-movie-poster" />
                  ) : (
                    <div className="top-movie-poster-fallback" aria-hidden="true">
                      <span>{mediaFallbackEmoji(entry.type)}</span>
                    </div>
                  )}
                  <span className={`lb-type-badge type-${entry.type}`}>
                    <span className="lb-type-dot" aria-hidden="true" />
                    {mediaShortLabel(entry.type)}
                  </span>
                </div>
                <div className="mt-1.5">
                  <CompactPosterRating entry={entry} />
                </div>
                <p className="top-movie-title" title={entry.title}>
                  {entry.title}
                </p>
              </button>
            ))}
          </div>
        )}
      </section>

      {selectedEntry && (
        <div className="modal-overlay" onClick={() => setSelectedEntry(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="truncate">{selectedEntry.title}</h2>
              <button
                type="button"
                className="icon-close-btn"
                onClick={() => setSelectedEntry(null)}
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <div className="flex gap-4 items-start">
              {selectedEntry.posterUrl && (
                <img
                  src={selectedEntry.posterUrl}
                  alt={selectedEntry.title}
                  className="w-24 rounded-lg border shrink-0"
                  style={{ aspectRatio: "2 / 3", objectFit: "cover", borderColor: "var(--app-border)" }}
                />
              )}
              <div className="min-w-0 flex-1 flex flex-col gap-1.5">
                <p className="text-sm opacity-75 capitalize">
                  {friendlyType(selectedEntry.type)}
                  {selectedEntry.creator ? ` · ${selectedEntry.creator}` : ""}
                </p>
                <div className="text-base">
                  <CompactPosterRating entry={selectedEntry} />
                </div>
                {selectedEntry.headRating != null && selectedEntry.heartRating != null && (
                  <p className="text-xs opacity-70">
                    Head {selectedEntry.headRating}/5 · Heart {selectedEntry.heartRating}/5
                  </p>
                )}
                <p className="text-xs opacity-60">
                  Logged {new Date(selectedEntry.dateWatched).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </p>
                {selectedEntry.notes && (
                  <p className="entry-note mt-2">{selectedEntry.notes}</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
