import { readFile } from "node:fs/promises";
import { loadConfig } from "../apps/api/src/config.js";
import { connectDatabase } from "../apps/api/src/database.js";
import { provisionAdmin } from "../apps/api/src/auth/provision.js";

let client: Awaited<ReturnType<typeof connectDatabase>>["client"] | undefined;
try {
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== "--file" || !args[1])
    throw new Error("usage");
  const config = loadConfig();
  let credentials: unknown;
  try {
    credentials = JSON.parse(
      (await readFile(args[1], "utf8")).replace(/^\uFEFF/, ""),
    );
  } catch {
    throw new Error("private-file");
  }
  const connection = await connectDatabase(
    config.mongoUri,
    config.databaseName,
  );
  client = connection.client;
  await provisionAdmin(connection.database, credentials);
  console.log("Admin provisioned. Private credentials were not printed.");
} catch (error) {
  // Do not echo arbitrary file paths, parsed values, database errors or secrets.
  const known =
    error instanceof Error &&
    error.message ===
      "Admin already provisioned; existing credentials preserved";
  console.error(
    known
      ? error.message
      : "Admin provisioning failed. Supply a private UTF-8 JSON file with --file; username 3–80 allowed characters and password 12–128 characters. Check local environment/database configuration.",
  );
  process.exitCode = 1;
} finally {
  await client?.close();
}
