import { createServer, type Server } from "node:http";
import { createApp } from "../../apps/api/src/app.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdir, writeFile, rm } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { MongoClient } from "mongodb";
import path from "node:path";
const execute = promisify(execFile);
test("private provisioning CLI creates usable credentials once without disclosing or replacing them", async () => {
  assert.match(process.env.MONGODB_DB!, /^nutdeli_test(?:_|$)/);
  const client = new MongoClient(process.env.MONGODB_URI!);
  const directory = path.resolve(".runtime", "auth-provision-test");
  const credentialFile = path.join(directory, "credentials.json");
  const password = randomBytes(24).toString("base64url");
  await mkdir(directory, { recursive: true });
  await writeFile(
    credentialFile,
    "\uFEFF" + JSON.stringify({ username: "provision-owner", password }),
    { mode: 0o600 },
  );
  let server: Server | undefined;
  try {
    await client.connect();
    const admins = client
      .db(process.env.MONGODB_DB)
      .collection<{ _id: string; [key: string]: unknown }>("admins");
    await admins.deleteMany({});
    const command = [
      "--env-file=.env.test",
      "--import",
      "tsx",
      "scripts/provision-admin.ts",
      "--file",
      credentialFile,
    ];
    const result = await execute(process.execPath, command);
    assert.equal(
      result.stdout.trim(),
      "Admin provisioned. Private credentials were not printed.",
    );
    assert.ok(
      !result.stdout.includes(password) && !result.stderr.includes(password),
    );
    server = createServer(
      createApp(client.db(process.env.MONGODB_DB), {
        webOrigin: process.env.WEB_ORIGIN!,
      }),
    );
    await new Promise<void>((resolve) =>
      server!.listen(0, "127.0.0.1", resolve),
    );
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    async function signIn() {
      return fetch(
        `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}/api/admin/login`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: process.env.WEB_ORIGIN!,
            "X-CSRF-Token": "login",
          },
          body: JSON.stringify({ username: "provision-owner", password }),
        },
      );
    }
    assert.equal((await signIn()).status, 200);
    await writeFile(
      credentialFile,
      JSON.stringify({
        username: "replacement-owner",
        password: randomBytes(24).toString("base64url"),
      }),
      { mode: 0o600 },
    );
    await assert.rejects(
      execute(process.execPath, command),
      (error: unknown) => {
        const failure = error as { stdout: string; stderr: string };
        assert.ok(
          !failure.stdout.includes(password) &&
            !failure.stderr.includes(password),
        );
        assert.match(failure.stderr, /existing credentials preserved/);
        return true;
      },
    );
    assert.equal((await signIn()).status, 200);
  } finally {
    if (server)
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    await client.close();
    await rm(credentialFile, { force: true });
  }
});
