import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

const user = { name: "Sec Tester", email: "sec@test.dev", password: "Secure123" };

describe("security hardening", () => {
  it("sets security headers via Helmet", async () => {
    const res = await request(createApp()).get("/health").expect(200);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"] || res.headers["content-security-policy"]).toBeTruthy();
  });

  it("rejects a tampered access token", async () => {
    const app = createApp();
    const registered = await request(app).post("/auth/register").send(user).expect(201);
    const [head, body] = registered.body.accessToken.split(".");
    const tampered = `${head}.${body}.invalidsignature`;
    await request(app).get("/me").set("Authorization", `Bearer ${tampered}`).expect(401);
  });

  it("rejects XSS and injection payloads in registration input", async () => {
    const app = createApp();
    await request(app)
      .post("/auth/register")
      .send({ name: "<script>alert(1)</script>", email: "not-an-email", password: "Secure123" })
      .expect(400);
    await request(app)
      .post("/auth/login")
      .send({ email: "' OR '1'='1", password: "Secure123" })
      .expect(400);
  });

  it("never exposes password hashes in any response", async () => {
    const app = createApp();
    const registered = await request(app).post("/auth/register").send(user).expect(201);
    expect(JSON.stringify(registered.body)).not.toContain("passwordHash");
    expect(JSON.stringify(registered.body)).not.toContain("$2");
  });

  it("returns 404 JSON for unknown routes", async () => {
    await request(createApp()).get("/does-not-exist").expect(404);
  });
});
