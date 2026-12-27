export type Role = "admin" | "user";

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  createdAt: Date;
}

/**
 * In-memory store so the project runs anywhere with zero setup.
 * Swap this class for Postgres/SQLite in production; the API only
 * depends on these methods.
 */
export class Store {
  users = new Map<string, User>();
  /** sha256(refreshToken) -> userId, so raw refresh tokens are never stored. */
  refreshTokens = new Map<string, string>();

  findByEmail(email: string): User | undefined {
    return [...this.users.values()].find((u) => u.email === email.toLowerCase());
  }
  findById(id: string): User | undefined {
    return this.users.get(id);
  }
  add(user: User): void {
    this.users.set(user.id, user);
  }
}

export function publicUser(user: User) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}
