import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { getAuthUserId } from "@convex-dev/auth/server";

export const ratingSystemValidator = v.union(
  v.literal("head_heart"),
  v.literal("stars_5"),
  v.literal("score_10"),
  v.literal("thumbs"),
  v.literal("none")
);

export const colorThemeValidator = v.union(
  v.literal("rose"),
  v.literal("ocean"),
  v.literal("forest"),
  v.literal("lavender"),
  v.literal("amber"),
  v.literal("coral"),
  v.literal("teal"),
  v.literal("crimson"),
  v.literal("indigo"),
  v.literal("mono")
);

export const profileShowcaseValidator = v.union(
  v.literal("all"),
  v.literal("each"),
  v.literal("movie"),
  v.literal("book"),
  v.literal("tvshow"),
  v.literal("videogame"),
  v.literal("boardgame")
);

const profileVisibilityValidator = v.object({
  showTopMovies: v.boolean(),
  showJournalStats: v.boolean(),
  showContributionGraph: v.boolean(),
  showHeatmapAndScatter: v.boolean(),
});

export const DEFAULT_PROFILE_VISIBILITY = {
  showTopMovies: true,
  showJournalStats: true,
  showContributionGraph: true,
  showHeatmapAndScatter: true,
};

/** Returns the current authenticated user's ID, or null if not signed in. */
export const getCurrentUserId = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    return userId ?? null;
  },
});

/** Generates a short-lived upload URL for profile pictures. */
export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    return await ctx.storage.generateUploadUrl();
  },
});

/** Returns the current user's settings (defaulting to head_heart if unset). */
export const getUserSettings = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return {
        ratingSystem: "head_heart" as const,
        colorTheme: "rose",
        profileShowcase: "all" as const,
        profileVisibility: DEFAULT_PROFILE_VISIBILITY,
      };
    }
    const existing = await ctx.db
      .query("userSettings")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    const avatarUrl = existing?.avatarStorageId
      ? (await ctx.storage.getUrl(existing.avatarStorageId)) ?? undefined
      : undefined;
    return {
      ratingSystem: existing?.ratingSystem ?? ("head_heart" as const),
      colorTheme: existing?.colorTheme ?? "rose",
      displayName: existing?.displayName,
      bio: existing?.bio,
      avatarUrl,
      profileShowcase: existing?.profileShowcase ?? ("all" as const),
      profileVisibility: existing?.profileVisibility ?? DEFAULT_PROFILE_VISIBILITY,
    };
  },
});

/** Creates or updates the current user's rating system, color theme, and/or showcase preference. */
export const updateUserSettings = mutation({
  args: {
    ratingSystem: v.optional(ratingSystemValidator),
    colorTheme: v.optional(colorThemeValidator),
    profileShowcase: v.optional(profileShowcaseValidator),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const existing = await ctx.db
      .query("userSettings")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (existing) {
      const updates: {
        ratingSystem?: typeof args.ratingSystem;
        colorTheme?: typeof args.colorTheme;
        profileShowcase?: typeof args.profileShowcase;
      } = {};
      if (args.ratingSystem !== undefined) updates.ratingSystem = args.ratingSystem;
      if (args.colorTheme !== undefined) updates.colorTheme = args.colorTheme;
      if (args.profileShowcase !== undefined) updates.profileShowcase = args.profileShowcase;
      await ctx.db.patch("userSettings", existing._id, updates);
    } else {
      await ctx.db.insert("userSettings", {
        userId,
        ratingSystem: args.ratingSystem ?? "head_heart",
        colorTheme: args.colorTheme,
        profileShowcase: args.profileShowcase,
      });
    }
  },
});

/** Updates the current user's profile info (name, bio, avatar, showcase mode, and section visibility). */
export const updateUserProfile = mutation({
  args: {
    displayName: v.string(),
    bio: v.optional(v.string()),
    avatarStorageId: v.optional(v.id("_storage")),
    clearAvatar: v.optional(v.boolean()),
    profileShowcase: v.optional(profileShowcaseValidator),
    profileVisibility: v.optional(profileVisibilityValidator),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const trimmedName = args.displayName.trim();
    if (!trimmedName) throw new Error("Display name is required");

    const existing = await ctx.db
      .query("userSettings")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    const trimmedBio = args.bio !== undefined ? args.bio.trim() || undefined : existing?.bio;

    if (existing) {
      if ((args.clearAvatar || args.avatarStorageId) && existing.avatarStorageId && existing.avatarStorageId !== args.avatarStorageId) {
        try {
          await ctx.storage.delete(existing.avatarStorageId);
        } catch {
          /* ignore missing storage object */
        }
      }
      await ctx.db.patch("userSettings", existing._id, {
        displayName: trimmedName,
        bio: trimmedBio,
        avatarStorageId: args.clearAvatar
          ? undefined
          : args.avatarStorageId ?? existing.avatarStorageId,
        profileShowcase: args.profileShowcase ?? existing.profileShowcase ?? "all",
        profileVisibility: args.profileVisibility ?? existing.profileVisibility ?? DEFAULT_PROFILE_VISIBILITY,
      });
    } else {
      await ctx.db.insert("userSettings", {
        userId,
        ratingSystem: "head_heart",
        displayName: trimmedName,
        bio: trimmedBio,
        avatarStorageId: args.clearAvatar ? undefined : args.avatarStorageId,
        profileShowcase: args.profileShowcase ?? "all",
        profileVisibility: args.profileVisibility ?? DEFAULT_PROFILE_VISIBILITY,
      });
    }
  },
});
