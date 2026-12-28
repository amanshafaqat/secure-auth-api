import { createApp } from "./app.js";

const port = Number(process.env.PORT || 4000);
createApp(undefined, { seedDemoUsers: true }).listen(port, () => {
  console.log(`Secure Auth API at http://localhost:${port}`);
  if (!process.env.JWT_ACCESS_SECRET) {
    console.warn("Using dev JWT secrets. Set JWT_ACCESS_SECRET and JWT_REFRESH_SECRET in production.");
  }
});
