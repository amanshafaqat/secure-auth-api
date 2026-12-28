import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

describe("demo page and seeded accounts", () => {
  it("serves a working demo page at root, not bare JSON", async () => {
    const res = await request(createApp()).get("/").expect(200);
    expect(res.headers["content-type"]).toContain("text/html");
    expect(res.text).toContain("Secure");
    expect(res.text).toContain("admin@demo.dev");
    expect(res.text).toContain("/demo.js");
    const js = await request(createApp()).get("/demo.js").expect(200);
    expect(js.text).toContain("/auth/login");
  });

  it("exposes machine-readable info and richer health", async () => {
    const info = await request(createApp()).get("/api/info").expect(200);
    expect(info.body.endpoints.join(" ")).toContain("/auth/register");
    const health = await request(createApp()).get("/health").expect(200);
    expect(health.body.ok).toBe(true);
    expect(health.body.service).toBe("secure-auth-api");
  });

  it("seeded demo admin and user can log in, RBAC still enforced", async () => {
    const app = createApp(undefined, { seedDemoUsers: true });
    const admin = await request(app)
      .post("/auth/login")
      .send({ email: "admin@demo.dev", password: "Admin123!" })
      .expect(200);
    expect(admin.body.user.role).toBe("admin");
    await request(app)
      .get("/admin/users")
      .set("Authorization", `Bearer ${admin.body.accessToken}`)
      .expect(200);

    const user = await request(app)
      .post("/auth/login")
      .send({ email: "user@demo.dev", password: "User123!" })
      .expect(200);
    await request(app)
      .get("/admin/users")
      .set("Authorization", `Bearer ${user.body.accessToken}`)
      .expect(403);
    const me = await request(app)
      .get("/me")
      .set("Authorization", `Bearer ${user.body.accessToken}`)
      .expect(200);
    expect(me.body.user.email).toBe("user@demo.dev");
  });

  it("access token works on a fresh instance via signed claims", async () => {
    const first = createApp(undefined, { seedDemoUsers: true });
    const registered = await request(first)
      .post("/auth/register")
      .send({ name: "Cross Instance", email: "cross@test.dev", password: "Cross123" })
      .expect(201);
    expect(registered.body.user.role).toBe("user");
    // A different serverless instance with an empty store.
    const second = createApp();
    const me = await request(second)
      .get("/me")
      .set("Authorization", `Bearer ${registered.body.accessToken}`)
      .expect(200);
    expect(me.body.user.email).toBe("cross@test.dev");
  });

  it("answers CORS preflight", async () => {
    const res = await request(createApp())
      .options("/auth/login")
      .set("Origin", "https://example.com")
      .set("Access-Control-Request-Method", "POST")
      .expect(204);
    expect(res.headers["access-control-allow-origin"]).toBe("*");
  });
});
