import { createHash, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import type { User } from "./store.js";

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || "dev-only-access-secret-change-me";
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "dev-only-refresh-secret-change-me";

export function signAccessToken(user: User): string {
  return jwt.sign({ sub: user.id, role: user.role }, ACCESS_SECRET, { expiresIn: "15m" });
}

export function signRefreshToken(user: User): string {
  return jwt.sign({ sub: user.id, jti: randomUUID() }, REFRESH_SECRET, { expiresIn: "7d" });
}

export function verifyAccessToken(token: string): { sub: string; role: string } {
  return jwt.verify(token, ACCESS_SECRET) as { sub: string; role: string };
}

export function verifyRefreshToken(token: string): { sub: string } {
  return jwt.verify(token, REFRESH_SECRET) as { sub: string };
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
