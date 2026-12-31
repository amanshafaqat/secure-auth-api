import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

const admin = { name: "Aman Admin", email: "admin@test.dev", password: "Admin123" };
const member = { name: "Mina Member", email: "mina@test.dev", password: "Member123" };

describe("secure auth api", () => {
  it("registers, logs in and returns the current user", async () => {
    const app = createApp();
    const registered = await request(app).post("/auth/register").send(admin).expect(201);
    expect(registered.body.user.role).toBe("admin");
    expect(registered.body.accessToken).toBeTruthy();

    const login = await request(app)
      .post("/auth/login")
      .send({ email: admin.email, password: admin.password })
      .expect(200);

    const me = await request(app)
      .get("/me")
      .set("Authorization", `Bearer ${login.body.accessToken}`)
      .expect(200);
    expect(me.body.user.email).toBe(admin.email);
    expect(me.body.user.passwordHash).toBeUndefined();
  });

  it("rejects weak passwords and duplicate emails", async () => {
    const app = createApp();
    await request(app)
      .post("/auth/register")
      .send({ name: "Weak", email: "weak@test.dev", password: "weak" })
      .expect(400);
    await request(app).post("/auth/register").send(admin).expect(201);
    await request(app).post("/auth/register").send(admin).expect(409);
  });

  it("rejects wrong passwords and missing tokens", async () => {
    const app = createApp();
    await request(app).post("/auth/register").send(admin).expect(201);
    await request(app)
      .post("/auth/login")
      .send({ email: admin.email, password: "Wrong123" })
      .expect(401);
    await request(app).get("/me").expect(401);
  });

  it("enforces RBAC on the admin route", async () => {
    const app = createApp();
    const first = await request(app).post("/auth/register").send(admin).expect(201);
    const second = await request(app).post("/auth/register").send(member).expect(201);
    expect(second.body.user.role).toBe("user");

    await request(app)
      .get("/admin/users")
      .set("Authorization", `Bearer ${second.body.accessToken}`)
      .expect(403);
    const list = await request(app)
      .get("/admin/users")
      .set("Authorization", `Bearer ${first.body.accessToken}`)
      .expect(200);
    expect(list.body.users).toHaveLength(2);
  });

  it("rotates refresh tokens and rejects reuse after logout", async () => {
    const app = createApp();
    const registered = await request(app).post("/auth/register").send(admin).expect(201);
    const refreshed = await request(app)
      .post("/auth/refresh")
      .send({ refreshToken: registered.body.refreshToken })
      .expect(200);
    expect(refreshed.body.refreshToken).not.toBe(registered.body.refreshToken);

    // Old token is dead after rotation.
    await request(app)
      .post("/auth/refresh")
      .send({ refreshToken: registered.body.refreshToken })
      .expect(401);

    await request(app)
      .post("/auth/logout")
      .send({ refreshToken: refreshed.body.refreshToken })
      .expect(204);
    await request(app)
      .post("/auth/refresh")
      .send({ refreshToken: refreshed.body.refreshToken })
      .expect(401);
  });

  it("revokes the whole session family when a rotated refresh token is replayed", async () => {
    const app = createApp();
    const registered = await request(app).post("/auth/register").send(admin).expect(201);
    // A second, separate login session for the same user.
    const otherSession = await request(app)
      .post("/auth/login")
      .send({ email: admin.email, password: admin.password })
      .expect(200);

    const refreshed = await request(app)
      .post("/auth/refresh")
      .send({ refreshToken: registered.body.refreshToken })
      .expect(200);

    // Replaying the rotated-away token looks like token theft.
    await request(app)
      .post("/auth/refresh")
      .send({ refreshToken: registered.body.refreshToken })
      .expect(401);

    // The current token of that session is revoked too, so the thief and
    // the real client both have to log in again.
    await request(app)
      .post("/auth/refresh")
      .send({ refreshToken: refreshed.body.refreshToken })
      .expect(401);

    // The other session is a different family and keeps working.
    await request(app)
      .post("/auth/refresh")
      .send({ refreshToken: otherSession.body.refreshToken })
      .expect(200);
  });

  it("allows a normal chain of refresh rotations", async () => {
    const app = createApp();
    let tokens = (await request(app).post("/auth/register").send(admin).expect(201)).body;
    for (let i = 0; i < 3; i++) {
      const next = await request(app)
        .post("/auth/refresh")
        .send({ refreshToken: tokens.refreshToken })
        .expect(200);
      expect(next.body.refreshToken).not.toBe(tokens.refreshToken);
      tokens = next.body;
    }
    const me = await request(app)
      .get("/me")
      .set("Authorization", `Bearer ${tokens.accessToken}`)
      .expect(200);
    expect(me.body.user.email).toBe(admin.email);
  });
});
