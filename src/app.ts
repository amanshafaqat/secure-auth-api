import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import express, { type NextFunction, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { loginSchema, refreshSchema, registerSchema } from "./schemas.js";
import { publicUser, Store, type Role, type User } from "./store.js";
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from "./tokens.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: User;
    }
  }
}

// Hash of a random value, generated once at startup. Login compares
// against this when the email is unknown, so unknown-email and
// wrong-password logins take the same bcrypt time and an attacker
// cannot tell which emails are registered by timing the response.
const dummyPasswordHash = bcrypt.hashSync(randomUUID(), 10);

export function createApp(store = new Store()) {
  const app = express();
  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(express.json({ limit: "100kb" }));

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: true,
    legacyHeaders: false,
  });

  function issueTokens(user: User) {
    const refreshToken = signRefreshToken(user);
    store.refreshTokens.set(hashToken(refreshToken), user.id);
    return { accessToken: signAccessToken(user), refreshToken };
  }

  function requireAuth(req: Request, res: Response, next: NextFunction) {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    try {
      const payload = verifyAccessToken(token);
      const user = store.findById(payload.sub);
      if (!user) return res.status(401).json({ error: "Unauthorized" });
      req.user = user;
      next();
    } catch {
      return res.status(401).json({ error: "Unauthorized" });
    }
  }

  function requireRole(role: Role) {
    return (req: Request, res: Response, next: NextFunction) => {
      if (req.user?.role !== role) return res.status(403).json({ error: "Forbidden" });
      next();
    };
  }

  app.get("/", (_req, res) => res.json({ name: "Secure Auth API", endpoints: ["/health", "POST /auth/register", "POST /auth/login", "POST /auth/refresh", "POST /auth/logout", "GET /me", "GET /admin/users"] }));
  app.get("/health", (_req, res) => res.json({ ok: true }));

  app.post("/auth/register", authLimiter, async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || "Invalid input" });
    }
    const { name, email, password } = parsed.data;
    if (store.findByEmail(email)) {
      return res.status(409).json({ error: "Email already registered" });
    }
    const user: User = {
      id: randomUUID(),
      name,
      email,
      passwordHash: await bcrypt.hash(password, 10),
      // First registered user becomes admin so the demo RBAC route is reachable.
      role: store.users.size === 0 ? "admin" : "user",
      createdAt: new Date(),
    };
    store.add(user);
    return res.status(201).json({ user: publicUser(user), ...issueTokens(user) });
  });

  app.post("/auth/login", authLimiter, async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const user = store.findByEmail(parsed.data.email);
    // Always run bcrypt, even for unknown emails (see dummyPasswordHash).
    const ok = await bcrypt.compare(
      parsed.data.password,
      user ? user.passwordHash : dummyPasswordHash,
    );
    if (!user || !ok) return res.status(401).json({ error: "Invalid email or password" });
    return res.json({ user: publicUser(user), ...issueTokens(user) });
  });

  app.post("/auth/refresh", authLimiter, (req, res) => {
    const parsed = refreshSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid input" });
    const tokenHash = hashToken(parsed.data.refreshToken);
    const userId = store.refreshTokens.get(tokenHash);
    try {
      const payload = verifyRefreshToken(parsed.data.refreshToken);
      if (!userId || payload.sub !== userId) throw new Error("unknown token");
    } catch {
      return res.status(401).json({ error: "Invalid refresh token" });
    }
    const user = store.findById(userId);
    if (!user) return res.status(401).json({ error: "Invalid refresh token" });
    store.refreshTokens.delete(tokenHash); // rotate: old refresh token dies here
    return res.json(issueTokens(user));
  });

  app.post("/auth/logout", (req, res) => {
    const parsed = refreshSchema.safeParse(req.body);
    if (parsed.success) store.refreshTokens.delete(hashToken(parsed.data.refreshToken));
    return res.status(204).send();
  });

  app.get("/me", requireAuth, (req, res) => res.json({ user: publicUser(req.user!) }));

  app.get("/admin/users", requireAuth, requireRole("admin"), (_req, res) => {
    res.json({ users: [...store.users.values()].map(publicUser) });
  });

  app.use((_req, res) => res.status(404).json({ error: "Not found" }));

  // Keep every error as JSON. Never send stack traces or HTML error pages.
  app.use((err: Error & { type?: string; status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    if (err.type === "entity.parse.failed") return res.status(400).json({ error: "Invalid JSON" });
    if (err.type === "entity.too.large") return res.status(413).json({ error: "Request body too large" });
    return res.status(500).json({ error: "Internal server error" });
  });
  return app;
}

export default createApp();
