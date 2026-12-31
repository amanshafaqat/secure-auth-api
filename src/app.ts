import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import express, { type NextFunction, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { demoHtml, demoJs } from "./demo.js";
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

export const DEMO_USERS = [
  { name: "Demo Admin", email: "admin@demo.dev", password: "Admin123!", role: "admin" as Role },
  { name: "Demo User", email: "user@demo.dev", password: "User123!", role: "user" as Role },
];

export function createApp(store = new Store(), options: { seedDemoUsers?: boolean } = {}) {
  if (options.seedDemoUsers) {
    // Seeded on every cold start so demo login works on any serverless
    // instance, even though registered users live in instance memory.
    for (const demo of DEMO_USERS) {
      if (!store.findByEmail(demo.email)) {
        store.add({
          id: `demo-${demo.role}`,
          name: demo.name,
          email: demo.email,
          passwordHash: bcrypt.hashSync(demo.password, 10),
          role: demo.role,
          createdAt: new Date(),
        });
      }
    }
  }
  const app = express();
  app.set("trust proxy", 1);
  app.use(helmet());
  app.disable("x-powered-by");
  // CORS so browser apps on other origins can call the API. Bearer tokens
  // are not cookies, so a wildcard origin does not leak credentials.
  app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    if (req.method === "OPTIONS") return res.status(204).send();
    next();
  });
  app.use(express.json({ limit: "100kb" }));

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: true,
    legacyHeaders: false,
  });

  function issueTokens(user: User, familyId: string = randomUUID()) {
    const refreshToken = signRefreshToken(user, familyId);
    store.refreshTokens.set(hashToken(refreshToken), { userId: user.id, familyId });
    return { accessToken: signAccessToken(user), refreshToken };
  }

  function requireAuth(req: Request, res: Response, next: NextFunction) {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : "";
    try {
      const payload = verifyAccessToken(token);
      // Prefer the stored user. If this serverless instance never saw the
      // registration, fall back to the signed token claims so /me still
      // works across instances. Signature and expiry are already verified.
      const user =
        store.findById(payload.sub) ??
        (payload.email && payload.name
          ? {
              id: payload.sub,
              name: payload.name,
              email: payload.email,
              passwordHash: "",
              role: (payload.role === "admin" ? "admin" : "user") as Role,
              createdAt: new Date(),
            }
          : undefined);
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

  app.get("/", (_req, res) => res.type("html").send(demoHtml));
  app.get("/demo.js", (_req, res) => res.type("application/javascript").send(demoJs));
  app.get("/api/info", (_req, res) =>
    res.json({
      name: "Secure Auth API",
      version: "1.1.0",
      storage: "in-memory demo store (resets on restart)",
      demoAccounts: DEMO_USERS.map((u) => ({ email: u.email, password: u.password, role: u.role })),
      endpoints: [
        "GET /health",
        "POST /auth/register {name,email,password}",
        "POST /auth/login {email,password}",
        "POST /auth/refresh {refreshToken}",
        "POST /auth/logout {refreshToken}",
        "GET /me (Bearer access token)",
        "GET /admin/users (Bearer, admin only)",
      ],
    }),
  );
  app.get("/health", (_req, res) =>
    res.json({ ok: true, service: "secure-auth-api", time: new Date().toISOString() }),
  );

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
    // Rotated markers only need to live as long as the token itself (7 days).
    store.pruneRotatedRefreshTokens(Date.now(), 7 * 24 * 60 * 60 * 1000);

    let payload: { sub: string; fam?: string };
    try {
      payload = verifyRefreshToken(parsed.data.refreshToken);
    } catch {
      return res.status(401).json({ error: "Invalid refresh token" });
    }

    // Reuse detection: this token was already rotated away once. Either the
    // real client lost sync or someone stole the old token, so revoke the
    // whole session family and force a fresh login. Other sessions of the
    // same user stay alive.
    const rotated = store.rotatedRefreshTokens.get(tokenHash);
    if (rotated && rotated.userId === payload.sub) {
      store.revokeRefreshFamily(rotated.familyId);
      return res.status(401).json({ error: "Invalid refresh token" });
    }

    const record = store.refreshTokens.get(tokenHash);
    if (!record || record.userId !== payload.sub) {
      return res.status(401).json({ error: "Invalid refresh token" });
    }
    const user = store.findById(record.userId);
    if (!user) return res.status(401).json({ error: "Invalid refresh token" });

    // Rotate within the same family: old token dies here, and its hash is
    // remembered so a later replay triggers the reuse check above.
    store.refreshTokens.delete(tokenHash);
    store.rotatedRefreshTokens.set(tokenHash, { ...record, rotatedAt: Date.now() });
    return res.json(issueTokens(user, record.familyId));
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
