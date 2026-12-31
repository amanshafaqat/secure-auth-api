export type Role = "admin" | "user";

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: Date;
}

export interface RefreshTokenRecord {
  userId: string;
  /** One login session. Every rotation keeps the same family id. */
  familyId: string;
}

export interface RotatedRefreshTokenRecord extends RefreshTokenRecord {
  rotatedAt: number;
}

/**
 * In-memory store so the project runs anywhere with zero setup.
 * Swap this class for Postgres/SQLite in production; the API only
 * depends on these methods.
 */
export class Store {
  users = new Map<string, User>();
  /** sha256(refreshToken) -> record, so raw refresh tokens are never stored. */
  refreshTokens = new Map<string, RefreshTokenRecord>();
  /**
   * Hashes of refresh tokens that were already rotated away. Kept so a
   * replayed old token is recognised as reuse (a sign of token theft)
   * instead of looking like a merely unknown token.
   */
  rotatedRefreshTokens = new Map<string, RotatedRefreshTokenRecord>();

  findByEmail(email: string): User | undefined {
    return [...this.users.values()].find((u) => u.email === email.toLowerCase());
  }
  findById(id: string): User | undefined {
    return this.users.get(id);
  }
  add(user: User): void {
    this.users.set(user.id, user);
  }

  /** Revoke every live refresh token in one session family. */
  revokeRefreshFamily(familyId: string): void {
    for (const [hash, record] of this.refreshTokens) {
      if (record.familyId === familyId) this.refreshTokens.delete(hash);
    }
  }

  /** Drop rotated-token markers once the token itself would be expired. */
  pruneRotatedRefreshTokens(now: number, maxAgeMs: number): void {
    for (const [hash, record] of this.rotatedRefreshTokens) {
      if (now - record.rotatedAt > maxAgeMs) this.rotatedRefreshTokens.delete(hash);
    }
  }
}

export function publicUser(user: User) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}
