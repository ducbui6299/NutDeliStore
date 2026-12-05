import fs from "node:fs";
import path from "node:path";
import net from "node:net";
import { spawn, execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { MongoClient } from "mongodb";
const root = process.cwd();
const commonGit = execFileSync(
  "git",
  ["-c", "safe.directory=" + root, "rev-parse", "--git-common-dir"],
  { encoding: "utf8", windowsHide: true },
).trim();
const projectRoot = path.dirname(path.resolve(root, commonGit));
const runtime = path.join(projectRoot, ".runtime", "mongo");
const stateFile = path.join(runtime, "local.json");
const command = process.argv[2];
const port = 27018;
const mongod =
  process.env.MONGOD_PATH ||
  "C:/Program Files/MongoDB/Server/8.2/bin/mongod.exe";
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function connect(uri) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 1500 });
  await client.connect();
  return client;
}
async function start() {
  if (!fs.existsSync(stateFile)) throw new Error("Run npm run db:setup first");
  const state = JSON.parse(fs.readFileSync(stateFile, "utf8"));
  try {
    const client = await connect(state.adminUri);
    await client.db("admin").command({ ping: 1 });
    await client.close();
    console.log("Project MongoDB already running on port 27018");
    return;
  } catch {
    /* check port ownership below */
  }
  await new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", () =>
      reject(
        new Error("Port 27018 is occupied; refusing to touch that process"),
      ),
    );
    probe.listen(port, "127.0.0.1", () => probe.close(resolve));
  });
  const child = spawn(
    mongod,
    [
      "--dbpath",
      path.join(runtime, "data"),
      "--logpath",
      path.join(runtime, "mongod.log"),
      "--logappend",
      "--bind_ip",
      "127.0.0.1",
      "--port",
      String(port),
      "--replSet",
      "nutdeli-local",
      "--keyFile",
      path.join(runtime, "keyfile"),
    ],
    { detached: true, windowsHide: true, stdio: "ignore" },
  );
  await new Promise((resolve, reject) => {
    child.once("spawn", resolve);
    child.once("error", reject);
  });
  child.unref();
  fs.writeFileSync(path.join(runtime, "pid"), String(child.pid));
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      const client = await connect(
        state.initialized
          ? state.adminUri
          : "mongodb://127.0.0.1:27018/?directConnection=true",
      );
      await client.close();
      console.log("Project MongoDB started on port 27018");
      return;
    } catch {
      await delay(500);
    }
  }
  throw new Error(
    "Project MongoDB did not start; inspect .runtime/mongo/mongod.log locally",
  );
}
async function setup() {
  if (fs.existsSync(stateFile)) {
    await start();
    const state = JSON.parse(fs.readFileSync(stateFile, "utf8"));
    if (!state.initialized)
      throw new Error("Previous setup incomplete; inspect private local state");
    writeEnvironment(state);
    console.log("Existing project data and private configuration preserved");
    return;
  }
  for (const name of [".env", ".env.test", "apps/web/.env.local"])
    if (fs.existsSync(name))
      throw new Error(
        "Existing environment files found; move them aside before first db:setup",
      );
  fs.mkdirSync(path.join(runtime, "data"), { recursive: true });
  fs.writeFileSync(
    path.join(runtime, "keyfile"),
    randomBytes(512).toString("base64"),
    { mode: 0o600 },
  );
  const password = randomBytes(36).toString("hex");
  const appPassword = randomBytes(36).toString("hex");
  const testPassword = randomBytes(36).toString("hex");
  const suffix = "?authSource=admin&replicaSet=nutdeli-local";
  const adminUri =
    "mongodb://nutdeli_owner:" + password + "@127.0.0.1:27018/" + suffix;
  const state = { adminUri, initialized: false };
  fs.writeFileSync(stateFile, JSON.stringify(state), { mode: 0o600 });
  await start();
  const bootstrap = await connect(
    "mongodb://127.0.0.1:27018/?directConnection=true",
  );
  await bootstrap.db("admin").command({
    replSetInitiate: {
      _id: "nutdeli-local",
      members: [{ _id: 0, host: "localhost:27018" }],
    },
  });
  for (let attempt = 0; attempt < 60; attempt++) {
    const hello = await bootstrap.db("admin").command({ hello: 1 });
    if (hello.isWritablePrimary) break;
    await delay(500);
  }
  await bootstrap.db("admin").command({
    createUser: "nutdeli_owner",
    pwd: password,
    roles: [{ role: "root", db: "admin" }],
  });
  await bootstrap.close();
  const owner = await connect(adminUri);
  await owner.db("admin").command({
    createUser: "nutdeli_app",
    pwd: appPassword,
    roles: [{ role: "readWrite", db: "nutdeli" }],
  });
  await owner.db("admin").command({
    createUser: "nutdeli_test",
    pwd: testPassword,
    roles: [{ role: "readWrite", db: "nutdeli_test" }],
  });
  await owner.close();
  state.initialized = true;
  fs.writeFileSync(stateFile, JSON.stringify(state), { mode: 0o600 });
  state.appUri =
    "mongodb://nutdeli_app:" + appPassword + "@127.0.0.1:27018/" + suffix;
  state.testUri =
    "mongodb://nutdeli_test:" + testPassword + "@127.0.0.1:27018/" + suffix;
  fs.writeFileSync(stateFile, JSON.stringify(state), { mode: 0o600 });
  writeEnvironment(state);
  console.log(
    "Created isolated authenticated replica set, scoped app/test users and private environment files. No credentials printed.",
  );
}
function writeEnvironment(state) {
  const env = (uri, db, apiPort, uploads) =>
    "MONGODB_URI=" +
    uri +
    "\nMONGODB_DB=" +
    db +
    "\nAPI_PORT=" +
    apiPort +
    "\nWEB_ORIGIN=http://127.0.0.1:3000\nSESSION_SECRET=" +
    randomBytes(48).toString("hex") +
    "\nCOOKIE_SECURE=false\nUPLOAD_DIR=" +
    uploads.replaceAll("\\", "/") +
    "\n";
  const values = {
    ".env": env(
      state.appUri,
      "nutdeli",
      4000,
      path.join(projectRoot, ".runtime", "uploads"),
    ),
    ".env.test": env(
      state.testUri,
      "nutdeli_test",
      4001,
      path.join(projectRoot, ".runtime", "test-uploads"),
    ),
    "apps/web/.env.local": "API_INTERNAL_URL=http://127.0.0.1:4000\n",
  };
  for (const [name, content] of Object.entries(values))
    if (!fs.existsSync(name)) fs.writeFileSync(name, content, { mode: 0o600 });
}

async function testEnvironment() {
  const suffix = process.argv[3];
  const apiPort = Number(process.argv[4] || 4001);
  const webPort = Number(process.argv[5] || 3001);
  if (
    !/^[a-z][a-z0-9_]{0,30}$/.test(suffix || "") ||
    !Number.isInteger(apiPort) ||
    !Number.isInteger(webPort) ||
    apiPort < 1024 ||
    apiPort > 65535 ||
    webPort < 1024 ||
    webPort > 65535
  )
    throw new Error("Use a unique lowercase suite name and valid ports");
  const state = JSON.parse(fs.readFileSync(stateFile, "utf8"));
  state.testEnvironments ||= {};
  if (!state.testEnvironments[suffix]) {
    const password = randomBytes(36).toString("hex");
    const database = "nutdeli_test_" + suffix;
    const username = "nutdeli_test_" + suffix;
    const owner = await connect(state.adminUri);
    try {
      await owner
        .db("admin")
        .command({
          createUser: username,
          pwd: password,
          roles: [{ role: "readWrite", db: database }],
        });
    } finally {
      await owner.close();
    }
    state.testEnvironments[suffix] = {
      database,
      uri:
        "mongodb://" +
        username +
        ":" +
        password +
        "@127.0.0.1:27018/?authSource=admin&replicaSet=nutdeli-local",
    };
    fs.writeFileSync(stateFile, JSON.stringify(state), { mode: 0o600 });
  }
  const suite = state.testEnvironments[suffix];
  const env =
    "MONGODB_URI=" +
    suite.uri +
    "\nMONGODB_DB=" +
    suite.database +
    "\nAPI_PORT=" +
    apiPort +
    "\nTEST_WEB_PORT=" +
    webPort +
    "\nWEB_ORIGIN=http://127.0.0.1:" +
    webPort +
    "\nSESSION_SECRET=" +
    randomBytes(48).toString("hex") +
    "\nCOOKIE_SECURE=false\nUPLOAD_DIR=" +
    path
      .join(projectRoot, ".runtime", "test-uploads", suffix)
      .replaceAll("\\", "/") +
    "\n";
  fs.writeFileSync(".env.test", env, { mode: 0o600 });
  console.log(
    "Dedicated suite database/user/media configured; credentials remain private.",
  );
}

try {
  if (command === "test-env") await testEnvironment();
  else if (command === "setup") await setup();
  else if (command === "start") await start();
  else if (command === "stop") {
    const state = JSON.parse(fs.readFileSync(stateFile, "utf8"));
    const client = await connect(state.adminUri);
    try {
      await client.db("admin").command({ shutdown: 1 });
    } catch (error) {
      if (
        error.codeName !== "ShutdownInProgress" &&
        error.name !== "MongoNetworkError"
      )
        throw error;
    } finally {
      await client.close();
    }
    console.log("Project MongoDB stopped; shared service untouched");
  } else throw new Error("Use setup, start or stop");
} catch {
  console.error(
    "Local MongoDB operation failed. Inspect private .runtime/mongo log and configuration; no shared service was changed.",
  );
  process.exitCode = 1;
}
