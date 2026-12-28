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
    const res = await request(createApp()).get("/does-not-exist").expect(404);
    expect(res.body).toEqual({ error: "Not found" });
  });

  it("returns clean JSON, not an HTML stack page, for malformed JSON", async () => {
    const res = await request(createApp())
      .post("/auth/login")
      .set("Content-Type", "application/json")
      .send("{not valid json")
      .expect(400);
    expect(res.body).toEqual({ error: "Invalid JSON" });
    expect(res.text).not.toContain("SyntaxError");
  });

  it("gives the same login error for unknown email and wrong password", async () => {
    const app = createApp();
    await request(app).post("/auth/register").send(user).expect(201);
    const unknown = await request(app)
      .post("/auth/login")
      .send({ email: "nobody@test.dev", password: "Secure123" })
      .expect(401);
    const wrong = await request(app)
      .post("/auth/login")
      .send({ email: user.email, password: "Wrong123" })
      .expect(401);
    expect(unknown.body).toEqual(wrong.body);
    expect(unknown.body).toEqual({ error: "Invalid email or password" });
  });

  it("rejects passwords longer than bcrypt's 72 character limit", async () => {
    const app = createApp();
    const tooLong = `Aa1${"x".repeat(70)}`; // 73 characters
    const res = await request(app)
      .post("/auth/register")
      .send({ name: "Long Pass", email: "long@test.dev", password: tooLong })
      .expect(400);
    expect(res.body.error).toContain("72");
    // Exactly 72 characters is still accepted.
    await request(app)
      .post("/auth/register")
      .send({ name: "Long Pass", email: "long@test.dev", password: tooLong.slice(0, 72) })
      .expect(201);
  });

  it("rejects an oversized request body with 413 JSON", async () => {
    const res = await request(createApp())
      .post("/auth/login")
      .send({ email: "a@test.dev", password: "x".repeat(150_000) })
      .expect(413);
    expect(res.body).toEqual({ error: "Request body too large" });
  });
});
