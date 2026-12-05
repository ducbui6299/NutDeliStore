import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { createServer, type Server } from "node:http";
import { MongoClient } from "mongodb";
import { provisionAdmin } from "../../apps/api/src/auth/provision.js";
import { createApp } from "../../apps/api/src/app.js";

assert.match(process.env.MONGODB_DB!, /^nutdeli_test(?:_|$)/);
const client = new MongoClient(process.env.MONGODB_URI!);
const database = client.db(process.env.MONGODB_DB);
const oldPassword = "password-suite-old-private";
const newPassword = "password-suite-new-private";
let server: Server;
let origin: string;
before(async () => {
  await client.connect();
  server = createServer(
    createApp(database, { webOrigin: process.env.WEB_ORIGIN! }),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  origin = `http://127.0.0.1:${address.port}`;
});
beforeEach(async () => {
  for (const collection of ["admins", "adminSessions", "adminLoginAttempts"])
    await database.collection(collection).deleteMany({});
  await provisionAdmin(database, {
    username: "password-owner",
    password: oldPassword,
  });
});
after(async () => {
  if (server)
    await new Promise<void>((resolve) => server.close(() => resolve()));
  await client.close();
});
async function login(password = oldPassword) {
  return fetch(origin + "/api/admin/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: process.env.WEB_ORIGIN!,
      "X-CSRF-Token": "login",
    },
    body: JSON.stringify({ username: "password-owner", password }),
  });
}
async function signIn() {
  const response = await login();
  assert.equal(response.status, 200);
  return {
    cookie: response.headers.get("set-cookie")!.split(";")[0]!,
    csrfToken: (await response.json()).csrfToken as string,
  };
}
function change(
  session: { cookie: string; csrfToken: string },
  body: unknown,
  extra: Record<string, string> = {},
) {
  return fetch(origin + "/api/admin/password", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: process.env.WEB_ORIGIN!,
      Cookie: session.cookie,
      "X-CSRF-Token": session.csrfToken,
      ...extra,
    },
    body: JSON.stringify(body),
  });
}
async function replay(cookie: string) {
  return fetch(origin + "/api/admin/session", { headers: { Cookie: cookie } });
}

test("password change verifies the current password, replaces credentials and revokes every previous session", async () => {
  const first = await signIn();
  const second = await signIn();
  const response = await change(first, {
    currentPassword: oldPassword,
    newPassword,
  });
  assert.equal(response.status, 204);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.match(response.headers.get("set-cookie")!, /Expires=Thu, 01 Jan 1970/);
  assert.equal((await replay(first.cookie)).status, 401);
  assert.equal((await replay(second.cookie)).status, 401);
  assert.equal((await login()).status, 401);
  assert.equal((await login(newPassword)).status, 200);
});
test("wrong current passwords, invalid bodies, anonymous callers and missing or hostile CSRF cannot change credentials", async () => {
  const session = await signIn();
  const body = { currentPassword: oldPassword, newPassword };
  assert.equal(
    (
      await fetch(origin + "/api/admin/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
    ).status,
    401,
  );
  const rejectedHeaders: Record<string, string>[] = [
    { "X-CSRF-Token": "" },
    { "X-CSRF-Token": "wrong" },
    { Origin: "https://hostile.example" },
  ];
  for (const extra of rejectedHeaders)
    assert.equal((await change(session, body, extra)).status, 403);
  const incorrect = await change(session, {
    ...body,
    currentPassword: "incorrect-current-password",
  });
  assert.equal(incorrect.status, 400);
  assert.equal(
    (await incorrect.json()).error.code,
    "CURRENT_PASSWORD_INCORRECT",
  );
  for (const invalid of [
    {},
    { ...body, newPassword: "short" },
    { ...body, newPassword: "x".repeat(129) },
    { ...body, authVersion: 99 },
    { ...body, currentPassword: { $ne: null } },
  ])
    assert.equal((await change(session, invalid)).status, 400);
  assert.equal((await replay(session.cookie)).status, 200);
  assert.equal((await login()).status, 200);
  assert.equal((await login(newPassword)).status, 401);
});
test("explicit local reset CLI changes the existing owner only, revokes old sessions and never logs credentials", async () => {
  const { execFile } = await import("node:child_process");
  const { promisify } = await import("node:util");
  const { mkdtemp, writeFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const path = await import("node:path");
  const execute = promisify(execFile);
  const directory = await mkdtemp(path.join(tmpdir(), "nutdeli-password-"));
  const file = path.join(directory, "reset.json");
  const first = await signIn();
  const second = await signIn();
  const command = [
    "--env-file=.env.test",
    "--import",
    "tsx",
    "scripts/reset-admin-password.ts",
    "--file",
    file,
  ];
  try {
    await writeFile(
      file,
      JSON.stringify({ username: "missing-owner", password: newPassword }),
      { mode: 0o600 },
    );
    await assert.rejects(execute(process.execPath, command));
    assert.equal((await replay(first.cookie)).status, 200);
    await writeFile(
      file,
      "\uFEFF" +
        JSON.stringify({ username: "password-owner", password: newPassword }),
      { mode: 0o600 },
    );
    const result = await execute(process.execPath, command);
    assert.match(result.stdout, /Admin password reset/);
    for (const secret of [
      oldPassword,
      newPassword,
      "password-owner",
      first.cookie,
      first.csrfToken,
    ])
      assert.ok(!(result.stdout + result.stderr).includes(secret));
    assert.equal((await replay(first.cookie)).status, 401);
    assert.equal((await replay(second.cookie)).status, 401);
    assert.equal((await login()).status, 401);
    assert.equal((await login(newPassword)).status, 200);
    // Provisioning stays create-only after recovery too.
    await assert.rejects(
      provisionAdmin(database, {
        username: "password-owner",
        password: oldPassword,
      }),
    );
    assert.equal((await login(newPassword)).status, 200);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
test("concurrent password changes cannot both verify the old password and overwrite one another", async () => {
  const first = await signIn();
  const second = await signIn();
  const alternatives = [newPassword, "password-suite-alternative-private"];
  const results = await Promise.all([
    change(first, {
      currentPassword: oldPassword,
      newPassword: alternatives[0],
    }),
    change(second, {
      currentPassword: oldPassword,
      newPassword: alternatives[1],
    }),
  ]);
  assert.deepEqual(results.map((result) => result.status).sort(), [204, 401]);
  const winner = results.findIndex((result) => result.status === 204);
  assert.equal((await login(alternatives[winner])).status, 200);
  assert.equal((await login(alternatives[1 - winner])).status, 401);
  assert.equal((await replay(first.cookie)).status, 401);
  assert.equal((await replay(second.cookie)).status, 401);
});
