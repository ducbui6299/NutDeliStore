import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { MongoClient } from "mongodb";
import { createServer, type Server } from "node:http";
import { createApp } from "../../apps/api/src/app.js";
const databaseName = process.env.MONGODB_DB!;
assert.match(databaseName, /^nutdeli_test(?:_|$)/);
const client = new MongoClient(process.env.MONGODB_URI!);
let server: Server;
let origin: string;
let clock = Date.now();
before(async () => {
  await client.connect();
  server = createServer(
    createApp(client.db(databaseName), {
      webOrigin: process.env.WEB_ORIGIN!,
      now: () => clock,
    }),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  origin = `http://127.0.0.1:${address.port}`;
});
beforeEach(async () => {
  clock = Date.now();
  await client.db(databaseName).collection("adminSessions").deleteMany({});
  await client.db(databaseName).collection("adminLoginAttempts").deleteMany({});
});
after(async () => {
  if (server)
    await new Promise<void>((resolve) => server.close(() => resolve()));
  await client.close();
});
test("every admin API rejects anonymous callers with safe uncached feedback", async () => {
  for (const route of ["/api/admin/session", "/api/admin/future-feature"]) {
    const response = await fetch(origin + route);
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), {
      error: { code: "AUTH_REQUIRED", message: "Vui lòng đăng nhập quản trị." },
    });
  }
});

async function login(cookie?: string) {
  return fetch(origin + "/api/admin/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: process.env.WEB_ORIGIN!,
      "X-CSRF-Token": "login",
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify({
      username: "auth-owner",
      password: "test-only-long-password",
    }),
  });
}
test("a privately provisioned Admin signs in, rotates the session and signs out", async () => {
  const { hash, argon2id } = await import("argon2");
  await client
    .db(databaseName)
    .collection<{
      _id: string;
      username: string;
      passwordHash: string;
      authVersion: number;
    }>("admins")
    .replaceOne(
      { _id: "owner" },
      {
        username: "auth-owner",
        passwordHash: await hash("test-only-long-password", { type: argon2id }),
        authVersion: 1,
      },
      { upsert: true },
    );
  const first = await login();
  assert.equal(first.status, 200);
  const cookie = first.headers.get("set-cookie")!.split(";")[0]!;
  assert.match(first.headers.get("set-cookie")!, /HttpOnly/i);
  assert.match(first.headers.get("set-cookie")!, /SameSite=Lax/i);
  assert.doesNotMatch(first.headers.get("set-cookie")!, /Domain=/i);
  const second = await login(cookie);
  assert.equal(second.status, 200);
  const rotated = second.headers.get("set-cookie")!.split(";")[0]!;
  assert.notEqual(rotated, cookie);
  assert.equal(
    (
      await fetch(origin + "/api/admin/session", {
        headers: { Cookie: cookie },
      })
    ).status,
    401,
  );
  const session = await fetch(origin + "/api/admin/session", {
    headers: { Cookie: rotated },
  });
  assert.equal(session.status, 200);
  const data = await session.json();
  assert.equal(data.admin.username, "auth-owner");
  assert.ok(data.csrfToken.length >= 32);
  const logout = await fetch(origin + "/api/admin/logout", {
    method: "POST",
    headers: {
      Cookie: rotated,
      Origin: process.env.WEB_ORIGIN!,
      "X-CSRF-Token": data.csrfToken,
    },
  });
  assert.equal(logout.status, 204);
  assert.match(logout.headers.get("set-cookie")!, /Expires=Thu, 01 Jan 1970/);
  assert.equal(
    (
      await fetch(origin + "/api/admin/session", {
        headers: { Cookie: rotated },
      })
    ).status,
    401,
  );
});

test("trusted-origin login and session-bound CSRF protect mutations including logout", async () => {
  for (const headers of [
    { Origin: "https://hostile.example", "X-CSRF-Token": "login" },
    { Origin: "null", "X-CSRF-Token": "login" },
    { "X-CSRF-Token": "login" },
    { Origin: process.env.WEB_ORIGIN! },
  ] as Record<string, string>[]) {
    const response = await fetch(origin + "/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({
        username: "auth-owner",
        password: "test-only-long-password",
      }),
    });
    assert.equal(response.status, 403);
    assert.equal(response.headers.get("set-cookie"), null);
  }
  const signedIn = await login();
  const cookie = signedIn.headers.get("set-cookie")!.split(";")[0]!;
  const { csrfToken } = await signedIn.json();
  for (const headers of [
    { Origin: process.env.WEB_ORIGIN! },
    { Origin: process.env.WEB_ORIGIN!, "X-CSRF-Token": "wrong" },
    { Origin: process.env.WEB_ORIGIN!, "X-CSRF-Token": "é".repeat(64) },
    { Origin: "https://hostile.example", "X-CSRF-Token": csrfToken },
    { "X-CSRF-Token": csrfToken },
  ] as Record<string, string>[]) {
    const response = await fetch(origin + "/api/admin/logout", {
      method: "POST",
      headers: { Cookie: cookie, ...headers },
    });
    assert.equal(response.status, 403);
  }
  assert.equal(
    (
      await fetch(origin + "/api/admin/session", {
        headers: { Cookie: cookie },
      })
    ).status,
    200,
  );
  const logout = await fetch(origin + "/api/admin/logout", {
    method: "POST",
    headers: {
      Cookie: cookie,
      Referer: process.env.WEB_ORIGIN! + "/admin",
      "X-CSRF-Token": csrfToken,
    },
  });
  assert.equal(logout.status, 204);
});

test("idle and absolute server expiry reject sessions even before Mongo TTL cleanup", async () => {
  let response = await login();
  let cookie = response.headers.get("set-cookie")!.split(";")[0]!;
  clock += 30 * 60 * 1000;
  assert.equal(
    (
      await fetch(origin + "/api/admin/session", {
        headers: { Cookie: cookie },
      })
    ).status,
    401,
  );
  response = await login();
  cookie = response.headers.get("set-cookie")!.split(";")[0]!;
  for (let elapsed = 20; elapsed < 480; elapsed += 20) {
    clock += 20 * 60 * 1000;
    assert.equal(
      (
        await fetch(origin + "/api/admin/session", {
          headers: { Cookie: cookie },
        })
      ).status,
      200,
    );
  }
  clock += 20 * 60 * 1000;
  assert.equal(
    (
      await fetch(origin + "/api/admin/session", {
        headers: { Cookie: cookie },
      })
    ).status,
    401,
  );
});

test("a revoked authVersion and cookies replayed after logout cannot regain access", async () => {
  let response = await login();
  const oldCookie = response.headers.get("set-cookie")!.split(";")[0]!;
  await client
    .db(databaseName)
    .collection("admins")
    .updateOne({ username: "auth-owner" }, { $inc: { authVersion: 1 } });
  assert.equal(
    (
      await fetch(origin + "/api/admin/session", {
        headers: { Cookie: oldCookie },
      })
    ).status,
    401,
  );
  response = await login();
  const cookie = response.headers.get("set-cookie")!.split(";")[0]!;
  const { csrfToken } = await response.json();
  await Promise.all([
    ...Array.from({ length: 6 }, () =>
      fetch(origin + "/api/admin/session", { headers: { Cookie: cookie } }),
    ),
    fetch(origin + "/api/admin/logout", {
      method: "POST",
      headers: {
        Cookie: cookie,
        Origin: process.env.WEB_ORIGIN!,
        "X-CSRF-Token": csrfToken,
      },
    }),
  ]);
  assert.equal(
    (
      await fetch(origin + "/api/admin/session", {
        headers: { Cookie: cookie },
      })
    ).status,
    401,
  );
});

test("account/IP and aggregate IP login limits survive varied usernames and spoofed forwarding headers", async () => {
  async function attempt(username: string) {
    return fetch(origin + "/api/admin/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: process.env.WEB_ORIGIN!,
        "X-CSRF-Token": "login",
        "X-Forwarded-For": "203.0.113." + Math.floor(Math.random() * 100),
      },
      body: JSON.stringify({ username, password: "invalid-password" }),
    });
  }
  const unknown = await attempt("unknown-owner");
  const known = await attempt("auth-owner");
  assert.equal(unknown.status, 401);
  assert.deepEqual(await unknown.json(), await known.json());
  for (let count = 1; count < 5; count++)
    assert.equal((await attempt("auth-owner")).status, 401);
  const blocked = await attempt("auth-owner");
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get("retry-after"), "900");
  for (let count = 7; count < 30; count++)
    assert.equal((await attempt("different-owner-" + count)).status, 401);
  assert.equal((await attempt("one-more-owner")).status, 429);
  clock += 15 * 60 * 1000;
  assert.equal((await login()).status, 200);
});

test("malformed and oversized login JSON have safe client errors", async () => {
  const headers = {
    "Content-Type": "application/json",
    Origin: process.env.WEB_ORIGIN!,
    "X-CSRF-Token": "login",
  };
  assert.equal(
    (
      await fetch(origin + "/api/admin/login", {
        method: "POST",
        headers,
        body: "{",
      })
    ).status,
    400,
  );
  const oversized = await fetch(origin + "/api/admin/login", {
    method: "POST",
    headers,
    body: JSON.stringify({ password: "x".repeat(70000) }),
  });
  assert.equal(oversized.status, 413);
  assert.deepEqual(await oversized.json(), {
    error: { code: "PAYLOAD_TOO_LARGE", message: "Dữ liệu gửi lên quá lớn." },
  });
});

test("successful logins do not consume the account failure quota while aggregate IP attempts remain bounded", async () => {
  for (let count = 0; count < 6; count++)
    assert.equal((await login()).status, 200);
});

test("HTTPS session cookies are Secure, HttpOnly and host-only", async () => {
  const secureServer = createServer(
    createApp(client.db(databaseName), {
      webOrigin: "https://127.0.0.1:3002",
      sessionSecret: process.env.SESSION_SECRET!,
      cookieSecure: true,
    }),
  );
  await new Promise<void>((resolve) =>
    secureServer.listen(0, "127.0.0.1", resolve),
  );
  try {
    const address = secureServer.address();
    assert.ok(address && typeof address !== "string");
    const response = await fetch(
      `http://127.0.0.1:${address.port}/api/admin/login`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://127.0.0.1:3002",
          "X-CSRF-Token": "login",
        },
        body: JSON.stringify({
          username: "auth-owner",
          password: "test-only-long-password",
        }),
      },
    );
    assert.equal(response.status, 200);
    const cookie = response.headers.get("set-cookie")!;
    assert.match(cookie, /; Secure/i);
    assert.match(cookie, /; HttpOnly/i);
    assert.match(cookie, /; Path=\//i);
    assert.doesNotMatch(cookie, /; Domain=/i);
  } finally {
    await new Promise<void>((resolve) => secureServer.close(() => resolve()));
  }
});
