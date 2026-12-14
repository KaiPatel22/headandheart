import { useEffect, useMemo, useState } from "react";
import { useAction } from "convex/react";
import { api } from "../convex/_generated/api";
import {
    computeJournalStats,
    friendlyType,
    getNormalizedScore,
    type HeadHeartEntry,
    type MediaEntry,
    type RatingSystem,
} from "./types";

interface StatsProps {
    entries: MediaEntry[];
    ratingSystem?: RatingSystem;
    onBack: () => void;
}

export default function StatsView({ entries, onBack }: StatsProps) {
    const stats = useMemo(() => computeJournalStats(entries), [entries]);
    const worldComparison = useWorldComparison(entries);

    const scaleDistributions = useMemo(() => {
        const starBuckets = Array.from({ length: 10 }, (_, idx) => ({
            label: `${((idx + 1) * 0.5).toFixed(idx % 2 === 0 ? 1 : 0)}★`,
            count: 0,
        }));
        const score10Buckets = Array.from({ length: 10 }, (_, idx) => ({
            label: `${idx + 1}/10`,
            count: 0,
        }));
        let starTotal = 0;
        let score10Total = 0;
        for (const e of entries) {
            if (e.ratingSystem === "stars_5" && e.rating != null && e.rating > 0) {
                const slot = Math.min(9, Math.max(0, Math.round(e.rating * 2) - 1));
                starBuckets[slot].count++;
                starTotal++;
            } else if (e.ratingSystem === "score_10" && e.rating != null && e.rating >= 1) {
                const slot = Math.min(9, Math.max(0, Math.round(e.rating) - 1));
                score10Buckets[slot].count++;
                score10Total++;
            }
        }
        return { starBuckets, starTotal, score10Buckets, score10Total };
    }, [entries]);

    return (
        <div className="flex flex-col gap-5 pb-12">
            <section className="page-sheet">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <h1 className="text-4xl">Journal Stats</h1>
                    <button onClick={onBack} className="btn btn-ghost btn-sm">← Back</button>
                </div>
                <div className="stats-grid mt-5">
                    <StatCard label="Finished" value={stats.total.toString()} detail="entries" />
                    <StatCard
                        label="Average"
                        value={stats.ratedCount > 0 ? stats.averageRating.toFixed(1) : "—"}
                        detail={stats.ratedCount > 0 ? `across ${stats.ratedCount} rated` : "no ratings yet"}
                    />
                    <StatCard label="Top type" value={stats.topTypeLabel} detail={`${stats.topTypeCount} logged`} />
                    <StatCard label="Streak" value={`${stats.currentStreak}`} detail="weeks" />
                </div>
            </section>

            {entries.length === 0 ? (
                <div className="empty-state">
                    <p className="empty-line">No stats yet.</p>
                    <p className="empty-sub">Log a finished title first.</p>
                </div>
            ) : (
                <>
                    {stats.hhEntries.length > 0 && (
                        <>
                            <Section title="Head & Heart">
                                <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto] gap-6 items-center">
                                    <div>
                                        <h3 className="stats-section-title">{stats.personality.title}</h3>
                                        <div className="mt-4 flex items-center gap-3">
                                            <span className="text-3xl" aria-hidden="true">{stats.personality.icon}</span>
                                            <div>
                                                <p className="font-semibold">
                                                    Head {stats.averageHead.toFixed(1)} · Heart {stats.averageHeart.toFixed(1)}
                                                </p>
                                                <p className="margin-note">{stats.headHeartInsight}</p>
                                            </div>
                                        </div>
                                    </div>
                                    <TasteGalaxy entries={stats.hhEntries} />
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5 text-sm">
                                    <p className="margin-note">Most common: {stats.hotZone}</p>
                                    <p className="margin-note">Empty corners: {stats.voidZone}</p>
                                </div>
                            </Section>

                            <Section title="Head & Heart Ratings">
                                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                                    <RatingDistribution title="Head" counts={stats.headDistribution} color="var(--color-secondary)" />
                                    <RatingDistribution title="Heart" counts={stats.heartDistribution} color="var(--color-primary)" />
                                </div>
                            </Section>
                        </>
                    )}

                    {(scaleDistributions.starTotal > 0 || scaleDistributions.score10Total > 0) && (
                        <Section title="Rating Distribution">
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                                {scaleDistributions.starTotal > 0 && (
                                    <BucketDistribution
                                        title={`5-Star Ratings (${scaleDistributions.starTotal})`}
                                        buckets={scaleDistributions.starBuckets}
                                        color="var(--color-primary)"
                                    />
                                )}
                                {scaleDistributions.score10Total > 0 && (
                                    <BucketDistribution
                                        title={`Out of 10 (${scaleDistributions.score10Total})`}
                                        buckets={scaleDistributions.score10Buckets}
                                        color="var(--color-secondary)"
                                    />
                                )}
                            </div>
                        </Section>
                    )}

                    <Section title="By Type">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-5">
                            {stats.perType.slice().sort((a, b) => b.count - a.count).map((media) => (
                                <div key={media.type}>
                                    <div className="flex items-baseline justify-between gap-3">
                                        <h3 className="stats-section-title capitalize">{friendlyType(media.type)}</h3>
                                        <span className="text-sm opacity-60">{media.count} logged</span>
                                    </div>
                                    {media.best && <p className="margin-note">Top: {media.best}</p>}
                                    {media.hhCount > 0 && (
                                        <div className="mt-3 grid grid-cols-[4rem_1fr] gap-2.5 text-xs items-center">
                                            <span>Head {media.avgHead.toFixed(1)}</span>
                                            <div className="chart-bar-track">
                                                <div className="chart-bar-fill" style={{ width: `${media.avgHead * 20}%`, background: "var(--color-secondary)" }} />
                                            </div>
                                            <span>Heart {media.avgHeart.toFixed(1)}</span>
                                            <div className="chart-bar-track">
                                                <div className="chart-bar-fill" style={{ width: `${media.avgHeart * 20}%`, background: "var(--color-primary)" }} />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </Section>

                    {stats.favorites.length > 0 && (
                        <Section title="Favorites">
                            <div className="favorites-list">
                                {stats.favorites.map(({ entry, score }, index) => (
                                    <div className="favorite-item" key={entry._id}>
                                        <span className="favorite-rank">{index + 1}</span>
                                        {entry.posterUrl && <img src={entry.posterUrl} alt="" className="favorite-poster" />}
                                        <span className="min-w-0 flex-1">
                                            <strong className="block truncate">{entry.title}</strong>
                                            <span className="text-xs opacity-65 capitalize">{friendlyType(entry.type)}</span>
                                        </span>
                                        {score !== null && <span className="diary-score">{score.toFixed(1)}</span>}
                                    </div>
                                ))}
                            </div>
                        </Section>
                    )}

                    {stats.journey.hasAny && (
                        <Section title="Journey &amp; Pace">
                            <div className="stats-grid">
                                {stats.journey.avgFinishMs !== null && (
                                    <StatCard
                                        label="Avg to finish"
                                        value={formatDuration(stats.journey.avgFinishMs)}
                                        detail={`across ${stats.journey.finishCount} tracked`}
                                    />
                                )}
                                {stats.journey.avgWishlistMs !== null && (
                                    <StatCard
                                        label="Avg wishlist wait"
                                        value={formatDuration(stats.journey.avgWishlistMs)}
                                        detail={`across ${stats.journey.wishlistCount} tracked`}
                                    />
                                )}
                                {stats.journey.fastestFinish && (
                                    <StatCard
                                        label="Fastest finish"
                                        value={formatDuration(stats.journey.fastestFinish.ms)}
                                        detail={stats.journey.fastestFinish.title}
                                    />
                                )}
                                {stats.journey.longestWishlist && (
                                    <StatCard
                                        label="Longest wishlist → done"
                                        value={formatDuration(stats.journey.longestWishlist.ms)}
                                        detail={stats.journey.longestWishlist.title}
                                    />
                                )}
                            </div>
                            {stats.journey.byType.length > 0 && (
                                <div className="mt-5">
                                    <p className="margin-note mb-2">Mean time to finish by media type</p>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                        {stats.journey.byType.map((row) => (
                                            <div
                                                key={row.type}
                                                className="flex items-baseline justify-between gap-2 py-1.5 border-b"
                                                style={{ borderColor: "var(--app-rule)" }}
                                            >
                                                <span className="capitalize text-sm">{friendlyType(row.type)}</span>
                                                <span className="text-sm opacity-80">
                                                    <strong>{formatDuration(row.avgMs)}</strong>{" "}
                                                    <span className="opacity-60 text-xs">({row.count})</span>
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                            {stats.journey.longestInProgress && (
                                <p className="margin-note mt-4">
                                    Longest in progress: <strong>{stats.journey.longestInProgress.title}</strong> ({formatDuration(stats.journey.longestInProgress.ms)})
                                </p>
                            )}
                        </Section>
                    )}

                    <Section title="Activity">
                        <ContributionGraph entries={entries} />
                    </Section>

                    {stats.ratedCount > 0 && (
                        <Section title="vs World">
                            {worldComparison.loading ? (
                                <p className="margin-note">Loading…</p>
                            ) : worldComparison.compared === 0 ? (
                                <p className="margin-note">Comparisons available for rated movies, shows, and books.</p>
                            ) : (
                                <>
                                    <h3 className="stats-section-title">{worldComparison.label}</h3>
                                    <p className="text-sm opacity-75">{worldComparison.description}</p>
                                    <div className="stats-grid mt-4">
                                        <StatCard label="Compared" value={worldComparison.compared.toString()} detail="titles" />
                                        <StatCard label="Avg gap" value={`${worldComparison.averageDifference.toFixed(1)}`} detail="points" />
                                        <StatCard label="Big gaps" value={`${worldComparison.bigDisagreements}%`} detail="≥1 point" />
                                    </div>
                                </>
                            )}
                        </Section>
                    )}

                    {stats.hhEntries.length > 0 && (
                        <Section title="Scatter">
                            <p className="margin-note mb-4">Each dot is a title. Diagonal = Head equals Heart.</p>
                            <MediaScatterPlot entries={stats.hhEntries} />
                        </Section>
                    )}
                </>
            )}
        </div>
    );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <section className="page-sheet almanac-section">
            <h2 className="stats-section-title">{title}</h2>
            {children}
        </section>
    );
}

export function StatCard({ label, value, detail }: { label: string; value: string; detail: string }) {
    return (
        <div className="stat-card">
            <p className="stat-label">{label}</p>
            <p className="stat-number">{value}</p>
            <p className="stat-detail">{detail}</p>
        </div>
    );
}

export function ContributionGraph({ entries }: { entries: MediaEntry[] }) {
    const { weeks, monthLabels, totalInYear, maxDayCount } = useMemo(() => {
        const dayCounts = new Map<string, number>();
        const toDateKey = (d: Date) =>
            `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

        entries.forEach((entry) => {
            const key = toDateKey(new Date(entry.dateWatched));
            dayCounts.set(key, (dayCounts.get(key) ?? 0) + 1);
        });

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        // Align end to Saturday of the current week, or start 52 weeks back from Sunday of current week
        const start = new Date(today);
        start.setDate(today.getDate() - today.getDay() - 52 * 7);

        const weekColumns: { date: Date; key: string; count: number; isFuture: boolean }[][] = [];
        const months: { colIndex: number; label: string }[] = [];
        let lastMonth = -1;
        let total = 0;
        let maxCount = 0;

        const cursor = new Date(start);
        for (let w = 0; w < 53; w++) {
            const col: { date: Date; key: string; count: number; isFuture: boolean }[] = [];
            for (let d = 0; d < 7; d++) {
                const cellDate = new Date(cursor);
                const key = toDateKey(cellDate);
                const isFuture = cellDate > today;
                const count = isFuture ? 0 : (dayCounts.get(key) ?? 0);
                if (!isFuture) {
                    total += count;
                    if (count > maxCount) maxCount = count;
                }
                if (d === 0 && cellDate.getMonth() !== lastMonth && !isFuture) {
                    months.push({
                        colIndex: w,
                        label: cellDate.toLocaleDateString(undefined, { month: "short" }),
                    });
                    lastMonth = cellDate.getMonth();
                }
                col.push({ date: cellDate, key, count, isFuture });
                cursor.setDate(cursor.getDate() + 1);
            }
            weekColumns.push(col);
        }

        return { weeks: weekColumns, monthLabels: months, totalInYear: total, maxDayCount: maxCount };
    }, [entries]);

    const getLevel = (count: number) => {
        if (count <= 0) return 0;
        if (maxDayCount <= 1) return 4;
        const ratio = count / maxDayCount;
        if (ratio <= 0.25) return 1;
        if (ratio <= 0.5) return 2;
        if (ratio <= 0.75) return 3;
        return 4;
    };

    return (
        <div className="contrib-wrapper">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                <p className="margin-note">
                    {totalInYear} {totalInYear === 1 ? "entry" : "entries"} logged in the last year
                </p>
                <div className="contrib-legend" aria-hidden="true">
                    <span>Less</span>
                    {[0, 1, 2, 3, 4].map((lvl) => (
                        <span key={lvl} className={`contrib-cell contrib-level-${lvl}`} />
                    ))}
                    <span>More</span>
                </div>
            </div>

            <div className="contrib-scroll">
                <div className="contrib-graph">
                    <div className="contrib-months" aria-hidden="true">
                        <span className="contrib-day-spacer" />
                        <div className="contrib-months-track" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(10px, 1fr))` }}>
                            {weeks.map((_, colIdx) => {
                                const m = monthLabels.find((item) => item.colIndex === colIdx);
                                return (
                                    <span key={colIdx} className="contrib-month-label">
                                        {m ? m.label : ""}
                                    </span>
                                );
                            })}
                        </div>
                    </div>

                    <div className="contrib-body">
                        <div className="contrib-days" aria-hidden="true">
                            <span></span>
                            <span>Mon</span>
                            <span></span>
                            <span>Wed</span>
                            <span></span>
                            <span>Fri</span>
                            <span></span>
                        </div>
                        <div className="contrib-grid" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(10px, 1fr))` }}>
                            {weeks.map((col, wIdx) => (
                                <div className="contrib-col" key={wIdx}>
                                    {col.map((cell) => {
                                        const level = cell.isFuture ? -1 : getLevel(cell.count);
                                        const dateLabel = cell.date.toLocaleDateString(undefined, {
                                            month: "short",
                                            day: "numeric",
                                            year: "numeric",
                                        });
                                        const title = cell.isFuture
                                            ? ""
                                            : `${cell.count === 0 ? "No entries" : `${cell.count} ${cell.count === 1 ? "entry" : "entries"}`} on ${dateLabel}`;
                                        return (
                                            <span
                                                key={cell.key}
                                                className={`contrib-cell ${level === -1 ? "contrib-future" : `contrib-level-${level}`}`}
                                                title={title}
                                                aria-label={title}
                                            />
                                        );
                                    })}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

function RatingDistribution({ title, counts, color }: { title: string; counts: number[]; color: string }) {
    const highest = Math.max(...counts, 1);
    return (
        <div>
            <h3 className="stats-section-title">{title}</h3>
            {counts.map((count, index) => (
                <div className="chart-bar-row" key={index}>
                    <span className="text-xs">{index} / 5</span>
                    <div className="chart-bar-track">
                        <div className="chart-bar-fill" style={{ width: `${(count / highest) * 100}%`, background: color }} />
                    </div>
                    <strong className="text-xs">{count}</strong>
                </div>
            ))}
        </div>
    );
}

function BucketDistribution({
    title,
    buckets,
    color,
}: {
    title: string;
    buckets: { label: string; count: number }[];
    color: string;
}) {
    const highest = Math.max(...buckets.map((b) => b.count), 1);
    return (
        <div>
            <h3 className="stats-section-title">{title}</h3>
            {buckets.map((bucket) => (
                <div className="chart-bar-row" key={bucket.label}>
                    <span className="text-xs">{bucket.label}</span>
                    <div className="chart-bar-track">
                        <div className="chart-bar-fill" style={{ width: `${(bucket.count / highest) * 100}%`, background: color }} />
                    </div>
                    <strong className="text-xs">{bucket.count}</strong>
                </div>
            ))}
        </div>
    );
}

function formatDuration(ms: number): string {
    const hours = ms / 3_600_000;
    if (hours < 24) {
        const roundedHours = Math.max(1, Math.round(hours));
        return hours < 1 ? "same day" : `${roundedHours}h`;
    }
    const days = ms / 86_400_000;
    if (days < 14) {
        const d = Math.round(days);
        return `${d} ${d === 1 ? "day" : "days"}`;
    }
    if (days < 60) {
        const w = (days / 7).toFixed(1).replace(/\.0$/, "");
        return `${w} wks`;
    }
    if (days < 365) {
        const m = (days / 30).toFixed(1).replace(/\.0$/, "");
        return `${m} mos`;
    }
    const y = (days / 365).toFixed(1).replace(/\.0$/, "");
    return `${y} yrs`;
}

export function TasteGalaxy({ entries }: { entries: HeadHeartEntry[] }) {
    const grid = Array(6).fill(0).map(() => Array(6).fill(0));
    let maxCount = 0;

    entries.forEach((e) => {
        const row = 5 - Math.floor(e.headRating);
        const col = Math.floor(e.heartRating);
        if (row >= 0 && row < 6 && col >= 0 && col < 6) {
            grid[row][col]++;
            maxCount = Math.max(maxCount, grid[row][col]);
        }
    });

    return (
        <div className="relative p-2 rounded inline-block" style={{ border: "1px solid var(--app-border)" }}>
            <div className="grid grid-cols-6 gap-1 w-[240px] h-[240px]">
                {grid.map((row, rIndex) =>
                    row.map((count, cIndex) => {
                        const intensity = maxCount > 0 ? count / maxCount : 0;
                        const avgRating = ((5 - rIndex) + cIndex) / 2;
                        const hue = 20 + (avgRating / 5) * 110;
                        const cellStyle =
                            count === 0
                                ? { backgroundColor: "var(--tape)", color: "transparent" }
                                : {
                                      backgroundColor: `hsl(${hue}, ${34 + intensity * 22}%, ${76 - intensity * 22}%)`,
                                      color: "#3a2b3a",
                                  };
                        return (
                            <div
                                key={`${rIndex}-${cIndex}`}
                                className="rounded-sm flex items-center justify-center text-xs font-bold relative group"
                                style={cellStyle}
                            >
                                {count > 0 && count}
                                <div
                                    className="absolute bottom-full mb-1 left-1/2 -translate-x-1/2 hidden group-hover:block text-xs p-1 rounded whitespace-nowrap z-10 pointer-events-none"
                                    style={{ background: "var(--paper-surface)", color: "var(--app-text)", border: "1px solid var(--app-border)" }}
                                >
                                    Head: {5 - rIndex}, Heart: {cIndex}
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
            <div className="absolute -left-7 top-1/2 -translate-y-1/2 -rotate-90 text-sm opacity-55" style={{ fontFamily: "var(--font-hand)" }}>
                Head
            </div>
            <div className="absolute bottom-[-1.5rem] left-1/2 -translate-x-1/2 text-sm opacity-55" style={{ fontFamily: "var(--font-hand)" }}>
                Heart
            </div>
        </div>
    );
}

export function MediaScatterPlot({ entries }: { entries: HeadHeartEntry[] }) {
    const size = 300;
    const padding = 30;

    const hashId = (id: string) => {
        let h = 0;
        for (let i = 0; i < id.length; i++) {
            h = ((h << 5) - h) + id.charCodeAt(i);
            h |= 0;
        }
        return h;
    };

    const points = entries.map((e) => {
        const seed = hashId(e._id);
        const jitterX = ((seed % 100) / 100 - 0.5) * 0.4;
        const jitterY = (((seed * 31 + 7) % 100) / 100 - 0.5) * 0.4;
        return { ...e, x: e.heartRating + jitterX, y: e.headRating + jitterY };
    });

    const scale = (val: number) => padding + (val / 5) * (size - 2 * padding);
    const invertScale = (val: number) => size - (padding + (val / 5) * (size - 2 * padding));

    const getColor = (t: string) => {
        if (t === "movie") return "var(--color-primary)";
        if (t === "book") return "var(--color-lavender)";
        if (t === "tvshow") return "var(--color-secondary)";
        if (t === "videogame") return "var(--color-accent)";
        return "var(--color-peach)";
    };

    return (
        <div className="w-full max-w-[380px] mx-auto rounded-xl p-4 aspect-square relative" style={{ background: "var(--desk)", border: "1px solid var(--app-border)" }}>
            <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full overflow-visible">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                    <g key={i}>
                        <line x1={scale(0)} y1={invertScale(i)} x2={scale(5)} y2={invertScale(i)} stroke="var(--app-rule)" strokeWidth="1" />
                        <line x1={scale(i)} y1={invertScale(0)} x2={scale(i)} y2={invertScale(5)} stroke="var(--app-rule)" strokeWidth="1" />
                        <text x={scale(0) - 10} y={invertScale(i)} dy="4" textAnchor="end" fontSize="10" fill="var(--app-muted)">{i}</text>
                        <text x={scale(i)} y={invertScale(0) + 15} textAnchor="middle" fontSize="10" fill="var(--app-muted)">{i}</text>
                    </g>
                ))}
                <text x={10} y={size / 2} transform={`rotate(-90 10,${size / 2})`} textAnchor="middle" fontSize="11" fill="var(--app-muted)" fontWeight="bold">HEAD</text>
                <text x={size / 2} y={size - 5} textAnchor="middle" fontSize="11" fill="var(--app-muted)" fontWeight="bold">HEART</text>
                <line x1={scale(0)} y1={invertScale(0)} x2={scale(5)} y2={invertScale(5)} stroke="var(--app-border)" strokeDasharray="4" strokeWidth="1.5" />
                {points.map((p) => (
                    <circle key={p._id} cx={scale(p.x)} cy={invertScale(p.y)} r={4} fill={getColor(p.type)} opacity={0.85}>
                        <title>{p.title} ({p.type}): Head {p.headRating}, Heart {p.heartRating}</title>
                    </circle>
                ))}
            </svg>
        </div>
    );
}

function useWorldComparison(entries: MediaEntry[]) {
    const getGlobalRating = useAction(api.lookup.getGlobalRating);
    const [comparisons, setComparisons] = useState<number[]>([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        const candidates = [...entries]
            .filter((entry) => (entry.type === "movie" || entry.type === "tvshow" || entry.type === "book") && getNormalizedScore(entry) !== null)
            .sort((a, b) => b.dateWatched - a.dateWatched)
            .slice(0, 12);
        let cancelled = false;
        if (candidates.length === 0) {
            void Promise.resolve().then(() => {
                if (!cancelled) {
                    setComparisons([]);
                    setLoading(false);
                }
            });
            return () => { cancelled = true; };
        }

        void Promise.resolve().then(() => {
            if (!cancelled) setLoading(true);
        });
        void Promise.all(
            candidates.map(async (entry) => {
                try {
                    const score = getNormalizedScore(entry);
                    if (score === null) return null;
                    const result = await getGlobalRating({ title: entry.title, type: entry.type });
                    if (result.globalRating === null) return null;
                    return score - result.globalRating;
                } catch {
                    return null;
                }
            })
        ).then((results) => {
            if (!cancelled) {
                setComparisons(results.filter((r): r is number => r !== null));
                setLoading(false);
            }
        });
        return () => { cancelled = true; };
    }, [entries, getGlobalRating]);

    const averageDifference = comparisons.length
        ? comparisons.reduce((sum, d) => sum + Math.abs(d), 0) / comparisons.length
        : 0;
    const signedDifference = comparisons.length
        ? comparisons.reduce((sum, d) => sum + d, 0) / comparisons.length
        : 0;
    const bigDisagreements = comparisons.length
        ? Math.round((comparisons.filter((d) => Math.abs(d) >= 1).length / comparisons.length) * 100)
        : 0;
    const label = signedDifference > 0.25 ? "Higher than average" : signedDifference < -0.25 ? "Lower than average" : "Near average";
    const description =
        signedDifference > 0.25
            ? "Your recent ratings run above the wider crowd."
            : signedDifference < -0.25
            ? "Your recent ratings run below the wider crowd."
            : "Your recent ratings land close to the wider crowd.";

    return { loading, compared: comparisons.length, averageDifference, bigDisagreements, label, description };
}
