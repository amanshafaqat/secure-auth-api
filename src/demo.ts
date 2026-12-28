export const demoHtml = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Secure Auth API — Live Demo</title>
<style>
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,sans-serif;background:#020617;color:#e2e8f0}
header{padding:44px 20px 26px;text-align:center;background:linear-gradient(135deg,#020617,#082f49 55%,#155e75)}
h1{margin:0;font-size:clamp(30px,6vw,52px)}h1 span{color:#22d3ee}.sub{color:#bae6fd;max-width:720px;margin:12px auto 0;line-height:1.55}
.pill{display:inline-block;margin:14px 4px 0;padding:6px 12px;border:1px solid #0e7490;border-radius:999px;color:#a5f3fc;font-size:13px}
main{max-width:1060px;margin:0 auto;padding:22px 16px 50px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:16px}
.card{background:#0f172a;border:1px solid #164e63;border-radius:16px;padding:20px}h2{margin:0 0 8px;color:#67e8f9;font-size:19px}
p{color:#cbd5e1;line-height:1.5}label{display:block;margin:12px 0 5px;font-size:14px;color:#94a3b8}
input{width:100%;padding:11px;border-radius:9px;border:1px solid #334155;background:#020617;color:#fff}
button{margin-top:14px;padding:11px 16px;border:0;border-radius:9px;background:#0284c7;color:#fff;font-weight:700;cursor:pointer}
button:hover{background:#0369a1}button.ghost{background:#1e293b}button:disabled{opacity:.5;cursor:not-allowed}
.row{display:flex;gap:9px;flex-wrap:wrap}.status{font-weight:700}.ok{color:#4ade80}.bad{color:#fda4af}
pre{background:#020617;border:1px solid #1e293b;border-radius:12px;padding:15px;overflow:auto;white-space:pre-wrap;word-break:break-word;min-height:120px;font-size:13px}
table{width:100%;border-collapse:collapse;font-size:14px}td,th{padding:9px 8px;border-bottom:1px solid #1e293b;text-align:left}code{color:#67e8f9}
.note{border-left:4px solid #f59e0b;background:#1c1917;padding:13px 15px;border-radius:8px;color:#fde68a}
footer{text-align:center;color:#64748b;padding:0 16px 34px}footer a{color:#22d3ee}
</style></head><body>
<header><h1>Secure <span>Auth API</span></h1>
<p class="sub">Production-style authentication API. Bcrypt password hashing, short-lived JWT access tokens, rotating refresh tokens, role-based access control, validation, rate limiting and security headers.</p>
<span class="pill">Node.js</span><span class="pill">Express</span><span class="pill">TypeScript</span><span class="pill">JWT</span><span class="pill">RBAC</span>
<p id="health" class="status">Checking API health…</p></header>
<main>
<div class="grid">
<section class="card"><h2>1. Register</h2><p>Create a real account through <code>POST /auth/register</code>. Password needs 8+ characters, one uppercase letter and one number.</p>
<form id="register-form"><label for="reg-name">Name</label><input id="reg-name" required minlength="2" autocomplete="name">
<label for="reg-email">Email</label><input id="reg-email" type="email" required autocomplete="email">
<label for="reg-password">Password</label><input id="reg-password" type="password" required autocomplete="new-password">
<button type="submit">Register</button></form></section>

<section class="card"><h2>2. Log in</h2><p>Use your new account, or a seeded demo account that works on every serverless instance.</p>
<p><code>admin@demo.dev / Admin123!</code><br><code>user@demo.dev / User123!</code></p>
<form id="login-form"><label for="login-email">Email</label><input id="login-email" type="email" required value="admin@demo.dev" autocomplete="username">
<label for="login-password">Password</label><input id="login-password" type="password" required value="Admin123!" autocomplete="current-password">
<button type="submit">Log in</button></form></section>

<section class="card"><h2>3. Use your token</h2><p id="session">Not logged in yet.</p>
<div class="row"><button id="me-btn" type="button">GET /me</button>
<button id="admin-btn" type="button">GET /admin/users</button>
<button id="refresh-btn" type="button" class="ghost">Refresh tokens</button>
<button id="logout-btn" type="button" class="ghost">Log out</button></div>
<p>Admin route proves RBAC. Log in as the demo user and it returns 403. Log in as admin and it returns the user list.</p></section>
</div>

<section class="card" style="margin-top:16px"><h2>Live API response</h2><pre id="output">Responses from the real API will appear here. Tokens are shortened on screen.</pre></section>

<section class="card" style="margin-top:16px"><h2>Endpoints</h2><table>
<tr><th>Method</th><th>Route</th><th>Access</th><th>Purpose</th></tr>
<tr><td>POST</td><td><code>/auth/register</code></td><td>Public</td><td>Create account, returns user + tokens</td></tr>
<tr><td>POST</td><td><code>/auth/login</code></td><td>Public</td><td>Log in, generic error on failure</td></tr>
<tr><td>POST</td><td><code>/auth/refresh</code></td><td>Refresh token</td><td>Rotate refresh token, old one dies</td></tr>
<tr><td>POST</td><td><code>/auth/logout</code></td><td>Refresh token</td><td>Revoke refresh token</td></tr>
<tr><td>GET</td><td><code>/me</code></td><td>Bearer token</td><td>Current user profile</td></tr>
<tr><td>GET</td><td><code>/admin/users</code></td><td>Admin only</td><td>List users, RBAC enforced on server</td></tr>
<tr><td>GET</td><td><code>/health</code></td><td>Public</td><td>Health check</td></tr>
<tr><td>GET</td><td><code>/api/info</code></td><td>Public</td><td>Machine-readable endpoint list</td></tr>
</table></section>

<p class="note" style="margin-top:16px">Honest demo limit: storage is in-memory, so registered accounts can reset when the serverless instance restarts. Seeded demo accounts always work, and access tokens carry signed profile claims so GET /me keeps working across instances. A production deployment would swap the store class for Postgres.</p>
</main>
<footer>Built by Aman Shafaqat · <a href="https://github.com/amanshafaqat/secure-auth-api">GitHub repository</a></footer>
<script src="/demo.js" defer></script>
</body></html>`;

export const demoJs = `
var accessToken = sessionStorage.getItem("accessToken") || "";
var refreshToken = sessionStorage.getItem("refreshToken") || "";
function out(title, status, data) {
  var copy = JSON.parse(JSON.stringify(data || {}));
  if (copy.accessToken) copy.accessToken = copy.accessToken.slice(0, 24) + "…";
  if (copy.refreshToken) copy.refreshToken = copy.refreshToken.slice(0, 24) + "…";
  document.getElementById("output").textContent =
    title + "  ->  HTTP " + status + "\\n\\n" + JSON.stringify(copy, null, 2);
}
function session(user) {
  document.getElementById("session").textContent = user
    ? "Logged in as " + user.name + " (" + user.email + "), role: " + user.role
    : "Not logged in yet.";
}
function save(data) {
  if (data.accessToken) { accessToken = data.accessToken; sessionStorage.setItem("accessToken", accessToken); }
  if (data.refreshToken) { refreshToken = data.refreshToken; sessionStorage.setItem("refreshToken", refreshToken); }
  if (data.user) session(data.user);
}
function call(title, path, options) {
  options = options || {};
  options.headers = options.headers || {};
  if (options.body) options.headers["Content-Type"] = "application/json";
  if (options.auth && accessToken) options.headers["Authorization"] = "Bearer " + accessToken;
  return fetch(path, options).then(function (res) {
    return res.text().then(function (text) {
      var data = {};
      try { data = text ? JSON.parse(text) : {}; } catch (e) { data = { raw: text }; }
      out(title, res.status, data);
      return { status: res.status, data: data };
    });
  }).catch(function (err) { out(title, "network error", { error: String(err) }); });
}
fetch("/health").then(function (r) { return r.json(); }).then(function (d) {
  var el = document.getElementById("health");
  el.textContent = d.ok ? "API status: online" : "API status: problem";
  el.className = "status " + (d.ok ? "ok" : "bad");
}).catch(function () {
  var el = document.getElementById("health");
  el.textContent = "API status: unreachable"; el.className = "status bad";
});
document.getElementById("register-form").addEventListener("submit", function (e) {
  e.preventDefault();
  call("POST /auth/register", "/auth/register", { method: "POST", body: JSON.stringify({
    name: document.getElementById("reg-name").value,
    email: document.getElementById("reg-email").value,
    password: document.getElementById("reg-password").value
  })}).then(function (r) { if (r && r.status === 201) save(r.data); });
});
document.getElementById("login-form").addEventListener("submit", function (e) {
  e.preventDefault();
  call("POST /auth/login", "/auth/login", { method: "POST", body: JSON.stringify({
    email: document.getElementById("login-email").value,
    password: document.getElementById("login-password").value
  })}).then(function (r) { if (r && r.status === 200) save(r.data); });
});
document.getElementById("me-btn").addEventListener("click", function () {
  if (!accessToken) { out("GET /me", "-", { error: "Log in first" }); return; }
  call("GET /me", "/me", { auth: true });
});
document.getElementById("admin-btn").addEventListener("click", function () {
  if (!accessToken) { out("GET /admin/users", "-", { error: "Log in first" }); return; }
  call("GET /admin/users", "/admin/users", { auth: true });
});
document.getElementById("refresh-btn").addEventListener("click", function () {
  if (!refreshToken) { out("POST /auth/refresh", "-", { error: "Log in first" }); return; }
  call("POST /auth/refresh", "/auth/refresh", { method: "POST", body: JSON.stringify({ refreshToken: refreshToken }) })
    .then(function (r) { if (r && r.status === 200) save(r.data); });
});
document.getElementById("logout-btn").addEventListener("click", function () {
  call("POST /auth/logout", "/auth/logout", { method: "POST", body: JSON.stringify({ refreshToken: refreshToken || "none-none-none" }) })
    .then(function () {
      accessToken = ""; refreshToken = "";
      sessionStorage.removeItem("accessToken"); sessionStorage.removeItem("refreshToken");
      session(null);
    });
});
if (accessToken) {
  fetch("/me", { headers: { Authorization: "Bearer " + accessToken } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (d) { if (d && d.user) session(d.user); })
    .catch(function () {});
}
`;
