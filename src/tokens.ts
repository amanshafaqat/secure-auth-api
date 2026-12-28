import { createHash, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import type { User } from "./store.js";

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || "dev-only-access-secret-change-me";
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || "dev-only-refresh-secret-change-me";

export function signAccessToken(user: User): string {
  return jwt.sign(
    { sub: user.id, role: user.role, name: user.name, email: user.email },
    ACCESS_SECRET,
    { expiresIn: "15m", issuer: "secure-auth-api" },
  );
}

export function signRefreshToken(user: User): string {
  return jwt.sign({ sub: user.id, jti: randomUUID() }, REFRESH_SECRET, { expiresIn: "7d", issuer: "secure-auth-api" });
}

export function verifyAccessToken(token: string): { sub: string; role: string; name?: string; email?: string } {
  return jwt.verify(token, ACCESS_SECRET, { issuer: "secure-auth-api" }) as {
    sub: string;
    role: string;
    name?: string;
    email?: string;
  };
}

export function verifyRefreshToken(token: string): { sub: string } {
  return jwt.verify(token, REFRESH_SECRET, { issuer: "secure-auth-api" }) as { sub: string };
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
