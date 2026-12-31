**Live demo:** https://secure-auth-api-amanshafaqat.vercel.app — interactive page: register, log in, call `/me`, test the admin route, refresh and log out, all against the real API.

<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:020617,50:0369a1,100:22d3ee&height=180&section=header&text=Secure%20Auth%20API&fontSize=42&fontColor=ffffff&animation=fadeIn&desc=JWT%20%2B%20refresh%20rotation%20%2B%20RBAC%20%2B%20Zod&descSize=16" alt="Secure Auth API" />

<img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js" />
<img src="https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white" alt="Express" />
<img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
<img src="https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white" alt="Vitest" />

</div>

## Problem

Authentication is easy to get wrong: long-lived tokens, refresh tokens stored in plain text, password hashes leaking in responses, and admin routes protected only in the frontend. This project is a small, clean, fully tested auth API that does those things properly. It is my flagship cyber security project while I apply for an MS in Cyber Security.

## Features

- Register and login with bcrypt password hashing (cost 10)
- Short-lived JWT access tokens (15 minutes) and refresh tokens (7 days)
- Refresh token rotation: every refresh invalidates the old token
- Refresh token reuse detection: replaying a rotated token revokes that whole session family (other sessions stay alive), so a stolen token cannot be used quietly
- Refresh tokens stored only as SHA-256 hashes; logout revokes them
- RBAC middleware: admin-only route enforced on the server
- Zod validation on every input, with a real password policy
- Generic login errors (no account enumeration, and login always runs bcrypt so response timing does not reveal registered emails)
- Helmet security headers, 100kb JSON body limit, rate limiting on auth routes
- In-memory store behind a small class, ready to swap for Postgres or SQLite
- Interactive demo page at `/` with live response viewer and endpoint table
- Seeded demo accounts on every instance: `admin@demo.dev / Admin123!` (admin) and `user@demo.dev / User123!` (user)
- CORS enabled for browser clients, machine-readable `GET /api/info`
- 21 automated tests covering the full auth lifecycle, security hardening and the demo flow

## Architecture

```text
secure-auth-api/
  src/
    server.ts    Entry point, reads PORT, warns on dev secrets
    app.ts       Express app factory: routes, auth + RBAC middleware
    schemas.ts   Zod schemas for register, login, refresh
    tokens.ts    JWT signing/verifying, refresh-token hashing
    store.ts     User + refresh-token store (in-memory, swappable)
  tests/
    auth.test.ts       Lifecycle: register, login, RBAC, rotation, logout
    security.test.ts   Headers, tampered tokens, payload rejection, no hash leaks
  .env.example   Documented environment variables
```

`createApp(store)` is a factory, so tests build a fresh app with a fresh store every time and never touch the network or a database.

## API endpoints

| Method | Route | Auth | Body | Success | Errors |
| --- | --- | --- | --- | --- | --- |
| POST | `/auth/register` | No | `name, email, password` | 201 user + tokens | 400 validation, 409 duplicate |
| POST | `/auth/login` | No | `email, password` | 200 user + tokens | 400, 401 generic |
| POST | `/auth/refresh` | Refresh token | `refreshToken` | 200 new tokens | 400, 401 |
| POST | `/auth/logout` | Refresh token | `refreshToken` | 204 | - |
| GET | `/me` | Bearer access token | - | 200 current user | 401 |
| GET | `/admin/users` | Bearer, admin role | - | 200 user list | 401, 403 |
| GET | `/health` | No | - | 200 `{ ok: true, service, time }` | - |
| GET | `/` | No | - | Interactive demo page | - |
| GET | `/api/info` | No | - | Endpoint list + demo accounts | - |

Demo accounts are seeded on every start (`admin@demo.dev / Admin123!`, `user@demo.dev / User123!`), so login always works even though storage is in-memory. Registered users always get the `user` role when demo seeding is on. In production, assign roles through an admin process, never by registration order.

Example:

```bash
curl -X POST http://localhost:4000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Aman","email":"aman@example.com","password":"Secure123"}'

curl http://localhost:4000/me -H "Authorization: Bearer <accessToken>"
```

## Setup

```bash
npm install
cp .env.example .env
npm run dev        # http://localhost:4000
```

Environment variables (see `.env.example`):

```bash
PORT=4000
JWT_ACCESS_SECRET=replace-with-a-long-random-secret
JWT_REFRESH_SECRET=replace-with-a-different-long-random-secret
```

If the secrets are not set, development defaults are used and the server prints a warning. Never use the defaults in production.

## Running tests

```bash
npm test           # Vitest + Supertest, 21 tests
npm run typecheck  # strict TypeScript check
```

Test coverage includes: register/login/me, weak password and duplicate email rejection, wrong password, missing and tampered tokens, RBAC allow/deny, refresh rotation, reuse detection revoking the session family, normal rotation chains, logout revocation, security headers, XSS/injection payload rejection, malformed and oversized JSON bodies, identical login errors for unknown email and wrong password, the 72 character password cap, and password hashes never appearing in responses.

## Security notes

- Passwords are hashed with bcrypt and never returned; tests assert no hash appears in any response body.
- Refresh tokens are stored as SHA-256 hashes, so a store leak does not leak usable tokens.
- Rotated refresh token hashes are remembered for 7 days. If an old token is replayed, that session family is revoked and the user must log in again, which limits the damage from a stolen refresh token.
- Access and refresh tokens use different secrets and different lifetimes.
- Login returns the same error for unknown email and wrong password, and always runs a bcrypt comparison (against a dummy hash for unknown emails) so timing does not reveal which emails exist.
- Passwords are capped at 72 characters, because bcrypt ignores anything past 72 bytes instead of failing.
- Auth routes are rate limited; request bodies are size limited; Helmet sets security headers.
- Known limits of this demo: in-memory store, so registered accounts and refresh tokens can reset when a serverless instance restarts. Seeded demo accounts always work, and access tokens carry signed name/email/role claims so `GET /me` works across instances. No email verification, password reset flow or MFA yet. See roadmap.

## Roadmap

- Postgres store with Prisma, keeping the same store interface
- Email verification and password reset with expiring tokens
- TOTP two-factor authentication
- Audit log for login, refresh and role changes
- Docker setup and GitHub Actions CI

## What I learned

- Why access tokens should be short-lived and refresh tokens must rotate
- Treating refresh tokens like passwords: hash at rest, revoke on logout
- Writing reusable auth and RBAC middleware instead of checks inside every route
- Testing security behaviour, not only features

---

Built by [Aman Shafaqat](https://github.com/amanshafaqat) · Open to onsite and remote roles · Applying for MS in Cyber Security
