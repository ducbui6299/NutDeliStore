// Compare actual private local values to repository source and shipped browser
// assets. Report only pass/fail and paths, never a matching value.
import { execFileSync } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { parseEnv } from "node:util";
import path from "node:path";
const root = process.cwd();
const common = execFileSync(
  "git",
  ["-c", "safe.directory=" + root, "rev-parse", "--git-common-dir"],
  { encoding: "utf8", cwd: root },
).trim();
const canonical = path.dirname(path.resolve(root, common));
const values = new Set();
for (const file of [".env", ".env.test"]) {
  const env = parseEnv(await readFile(path.join(root, file), "utf8"));
  for (const key of ["MONGODB_URI", "SESSION_SECRET"])
    if (env[key]) values.add(env[key]);
  if (env.MONGODB_URI) {
    const uri = new URL(env.MONGODB_URI);
    values.add(uri.password);
    values.add(decodeURIComponent(uri.password));
  }
}
const credentials = JSON.parse(
  (
    await readFile(
      path.join(canonical, ".runtime", "admin-credentials.json"),
      "utf8",
    )
  ).replace(/^\uFEFF/, ""),
);
values.add(credentials.password);
if (credentials.username?.length >= 8) values.add(credentials.username);
const needles = [...values]
  .filter((v) => typeof v === "string" && v.length >= 8)
  .map((v) => Buffer.from(v));
const sources = execFileSync(
  "git",
  [
    "-c",
    "safe.directory=" + root,
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
  ],
  { cwd: root, encoding: "utf8" },
)
  .split("\0")
  .filter(Boolean);
const assets = [];
async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await walk(file);
    else if (entry.isFile()) assets.push(file);
  }
}
await walk(path.join(root, "apps/web/.next/static"));
const matches = [];
for (const file of [
  ...new Set([...sources.map((file) => path.join(root, file)), ...assets]),
]) {
  const bytes = await readFile(file);
  if (needles.some((value) => bytes.includes(value)))
    matches.push(path.relative(root, file));
}
if (matches.length) {
  console.error(
    "FAIL actual private values detected in: " + matches.join(", "),
  );
  process.exitCode = 1;
} else
  console.log(
    `PASS actual private-value scan: ${sources.length} source files and ${assets.length} browser assets; no configured database/session/owner credentials found.`,
  );
