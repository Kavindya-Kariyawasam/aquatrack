const AUTH_ME_CACHE_TTL_MS = 60_000;

export type AuthMePayload = {
  success: boolean;
  user: {
    email: string;
    role: string;
    isApproved: boolean;
    name: string;
    gender: string;
    mainEvents: string[];
    extraEvents: string[];
  };
};

type CachedAuthMe = { expiresAt: number; payload: AuthMePayload };

declare global {
  var authMeCache: Map<string, CachedAuthMe> | undefined;
}

const authMeCache = global.authMeCache || new Map<string, CachedAuthMe>();
if (!global.authMeCache) {
  global.authMeCache = authMeCache;
}

export function getCachedAuthMe(userId: string): AuthMePayload | null {
  const cached = authMeCache.get(userId);
  return cached && cached.expiresAt > Date.now() ? cached.payload : null;
}

export function setCachedAuthMe(userId: string, payload: AuthMePayload) {
  authMeCache.set(userId, {
    expiresAt: Date.now() + AUTH_ME_CACHE_TTL_MS,
    payload,
  });
}

// Call after changing a user so the next /api/auth/me shows the new details.
export function invalidateAuthMe(userId: string) {
  authMeCache.delete(userId);
}
