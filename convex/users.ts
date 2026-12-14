import { v } from "convex/values";
import { query, mutation, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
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
      username: existing?.username,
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

/** Updates the current user's profile info (name, handle, bio, avatar, showcase mode, and section visibility). */
export const updateUserProfile = mutation({
  args: {
    displayName: v.string(),
    username: v.optional(v.string()),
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

    const normalizedUsername =
      args.username !== undefined
        ? args.username.trim().toLowerCase().replace(/^@+/, "").replace(/[^a-z0-9_.-]/g, "") || undefined
        : undefined;

    if (normalizedUsername) {
      const taken = await ctx.db
        .query("userSettings")
        .withIndex("by_username", (q) => q.eq("username", normalizedUsername))
        .first();
      if (taken && taken.userId !== userId) {
        throw new Error("That username is already taken");
      }
    }

    const existing = await ctx.db
      .query("userSettings")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();

    const trimmedBio = args.bio !== undefined ? args.bio.trim() || undefined : existing?.bio;
    const nextUsername = args.username !== undefined ? normalizedUsername : existing?.username;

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
        username: nextUsername,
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
        username: nextUsername,
        bio: trimmedBio,
        avatarStorageId: args.clearAvatar ? undefined : args.avatarStorageId,
        profileShowcase: args.profileShowcase ?? "all",
        profileVisibility: args.profileVisibility ?? DEFAULT_PROFILE_VISIBILITY,
      });
    }
  },
});

async function buildUserSummary(ctx: QueryCtx, targetUserId: Id<"users">) {
  const [settings, entries] = await Promise.all([
    ctx.db
      .query("userSettings")
      .withIndex("by_user", (q) => q.eq("userId", targetUserId))
      .first(),
    ctx.db
      .query("mediaEntries")
      .withIndex("by_user", (q) => q.eq("userId", targetUserId))
      .collect(),
  ]);
  const avatarUrl = settings?.avatarStorageId
    ? (await ctx.storage.getUrl(settings.avatarStorageId)) ?? undefined
    : undefined;
  return {
    userId: targetUserId,
    displayName: settings?.displayName ?? "Journaler",
    username: settings?.username,
    bio: settings?.bio,
    avatarUrl,
    entryCount: entries.length,
  };
}

/** Returns accepted friends, incoming requests, and outgoing requests for the signed-in user. */
export const getFriendsData = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) {
      return { friends: [], incomingRequests: [], outgoingRequests: [] };
    }

    const [asRequester, asAddressee] = await Promise.all([
      ctx.db
        .query("friendships")
        .withIndex("by_requester", (q) => q.eq("requesterId", userId))
        .collect(),
      ctx.db
        .query("friendships")
        .withIndex("by_addressee", (q) => q.eq("addresseeId", userId))
        .collect(),
    ]);

    const friends: Array<{
      friendshipId: Id<"friendships">;
      userId: Id<"users">;
      displayName: string;
      username?: string;
      bio?: string;
      avatarUrl?: string;
      entryCount: number;
    }> = [];
    const incomingRequests: typeof friends = [];
    const outgoingRequests: typeof friends = [];

    for (const f of asRequester) {
      const summary = await buildUserSummary(ctx, f.addresseeId);
      if (f.status === "accepted") {
        friends.push({ friendshipId: f._id, ...summary });
      } else {
        outgoingRequests.push({ friendshipId: f._id, ...summary });
      }
    }

    for (const f of asAddressee) {
      const summary = await buildUserSummary(ctx, f.requesterId);
      if (f.status === "accepted") {
        friends.push({ friendshipId: f._id, ...summary });
      } else {
        incomingRequests.push({ friendshipId: f._id, ...summary });
      }
    }

    return { friends, incomingRequests, outgoingRequests };
  },
});

/** Searches other users by display name or username and returns their relationship status. */
export const searchUsers = query({
  args: {
    query: v.string(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return [];

    const needle = args.query.trim().toLowerCase().replace(/^@+/, "");
    if (!needle) return [];

    const [allSettings, asRequester, asAddressee] = await Promise.all([
      ctx.db.query("userSettings").collect(),
      ctx.db
        .query("friendships")
        .withIndex("by_requester", (q) => q.eq("requesterId", userId))
        .collect(),
      ctx.db
        .query("friendships")
        .withIndex("by_addressee", (q) => q.eq("addresseeId", userId))
        .collect(),
    ]);

    const relationMap = new Map<
      string,
      { status: "accepted" | "pending_outgoing" | "pending_incoming"; friendshipId: Id<"friendships"> }
    >();
    for (const f of asRequester) {
      relationMap.set(f.addresseeId, {
        status: f.status === "accepted" ? "accepted" : "pending_outgoing",
        friendshipId: f._id,
      });
    }
    for (const f of asAddressee) {
      relationMap.set(f.requesterId, {
        status: f.status === "accepted" ? "accepted" : "pending_incoming",
        friendshipId: f._id,
      });
    }

    const matches = allSettings
      .filter((s) => {
        if (s.userId === userId) return false;
        const name = (s.displayName ?? "").toLowerCase();
        const handle = (s.username ?? "").toLowerCase();
        return name.includes(needle) || handle.includes(needle);
      })
      .slice(0, 12);

    const results = [];
    for (const s of matches) {
      const summary = await buildUserSummary(ctx, s.userId);
      const rel = relationMap.get(s.userId);
      results.push({
        ...summary,
        relation: rel?.status ?? ("none" as const),
        friendshipId: rel?.friendshipId,
      });
    }
    return results;
  },
});

/** Sends a friend request to another user (auto-accepts if an incoming request already exists). */
export const sendFriendRequest = mutation({
  args: {
    targetUserId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    if (args.targetUserId === userId) throw new Error("Cannot add yourself");

    const existingOut = await ctx.db
      .query("friendships")
      .withIndex("by_pair", (q) =>
        q.eq("requesterId", userId).eq("addresseeId", args.targetUserId)
      )
      .first();
    if (existingOut) return existingOut._id;

    const existingIn = await ctx.db
      .query("friendships")
      .withIndex("by_pair", (q) =>
        q.eq("requesterId", args.targetUserId).eq("addresseeId", userId)
      )
      .first();
    if (existingIn) {
      if (existingIn.status === "pending") {
        await ctx.db.patch("friendships", existingIn._id, { status: "accepted" });
      }
      return existingIn._id;
    }

    return await ctx.db.insert("friendships", {
      requesterId: userId,
      addresseeId: args.targetUserId,
      status: "pending",
      createdAt: Date.now(),
    });
  },
});

/** Accepts or declines an incoming friend request. */
export const respondToFriendRequest = mutation({
  args: {
    friendshipId: v.id("friendships"),
    accept: v.boolean(),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const row = await ctx.db.get("friendships", args.friendshipId);
    if (!row) throw new Error("Friend request not found");
    if (row.addresseeId !== userId) throw new Error("Not authorized");

    if (args.accept) {
      await ctx.db.patch("friendships", args.friendshipId, { status: "accepted" });
    } else {
      await ctx.db.delete("friendships", args.friendshipId);
    }
  },
});

/** Removes a friend or cancels an outgoing friend request. */
export const removeFriend = mutation({
  args: {
    friendshipId: v.id("friendships"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) throw new Error("Not authenticated");
    const row = await ctx.db.get("friendships", args.friendshipId);
    if (!row) throw new Error("Friendship not found");
    if (row.requesterId !== userId && row.addresseeId !== userId) {
      throw new Error("Not authorized");
    }
    await ctx.db.delete("friendships", args.friendshipId);
  },
});

/** Loads another user's public profile (name, bio, avatar, visibility settings, and library ratings). */
export const getPublicProfile = query({
  args: {
    targetUserId: v.id("users"),
  },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx);
    if (!userId) return null;

    const [settings, library, outRel, inRel, targetAsReq, targetAsAdd] = await Promise.all([
      ctx.db
        .query("userSettings")
        .withIndex("by_user", (q) => q.eq("userId", args.targetUserId))
        .first(),
      ctx.db
        .query("mediaEntries")
        .withIndex("by_user", (q) => q.eq("userId", args.targetUserId))
        .collect(),
      ctx.db
        .query("friendships")
        .withIndex("by_pair", (q) =>
          q.eq("requesterId", userId).eq("addresseeId", args.targetUserId)
        )
        .first(),
      ctx.db
        .query("friendships")
        .withIndex("by_pair", (q) =>
          q.eq("requesterId", args.targetUserId).eq("addresseeId", userId)
        )
        .first(),
      ctx.db
        .query("friendships")
        .withIndex("by_requester", (q) => q.eq("requesterId", args.targetUserId))
        .collect(),
      ctx.db
        .query("friendships")
        .withIndex("by_addressee", (q) => q.eq("addresseeId", args.targetUserId))
        .collect(),
    ]);

    const friendCount =
      targetAsReq.filter((f) => f.status === "accepted").length +
      targetAsAdd.filter((f) => f.status === "accepted").length;

    const avatarUrl = settings?.avatarStorageId
      ? (await ctx.storage.getUrl(settings.avatarStorageId)) ?? undefined
      : undefined;

    let relation: "none" | "accepted" | "pending_outgoing" | "pending_incoming" = "none";
    let friendshipId: Id<"friendships"> | undefined;
    if (outRel) {
      relation = outRel.status === "accepted" ? "accepted" : "pending_outgoing";
      friendshipId = outRel._id;
    } else if (inRel) {
      relation = inRel.status === "accepted" ? "accepted" : "pending_incoming";
      friendshipId = inRel._id;
    }

    return {
      userId: args.targetUserId,
      settings: {
        ratingSystem: settings?.ratingSystem ?? ("head_heart" as const),
        colorTheme: settings?.colorTheme ?? "rose",
        displayName: settings?.displayName ?? "Journaler",
        username: settings?.username,
        bio: settings?.bio,
        avatarUrl,
        profileShowcase: settings?.profileShowcase ?? ("all" as const),
        profileVisibility: settings?.profileVisibility ?? DEFAULT_PROFILE_VISIBILITY,
      },
      library,
      relation,
      friendshipId,
      friendCount,
    };
  },
});
