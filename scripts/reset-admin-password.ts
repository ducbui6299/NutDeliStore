import { readFile } from "node:fs/promises";
import { loadConfig } from "../apps/api/src/config.js";
import { connectDatabase } from "../apps/api/src/database.js";
import { resetAdminPassword } from "../apps/api/src/auth/reset.js";

let client: Awaited<ReturnType<typeof connectDatabase>>["client"] | undefined;
try {
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== "--file" || !args[1])
    throw new Error("usage");
  const input: unknown = JSON.parse(
    (await readFile(args[1], "utf8")).replace(/^\uFEFF/, ""),
  );
  const config = loadConfig();
  const connection = await connectDatabase(
    config.mongoUri,
    config.databaseName,
  );
  client = connection.client;
  await resetAdminPassword(connection.database, input);
  console.log(
    "Admin password reset. All previous sessions revoked. Sign in again.",
  );
} catch {
  // No arbitrary paths, submitted values, database errors or secrets in logs.
  console.error(
    "Admin password reset failed. Supply --file with private UTF-8 JSON containing the existing username and a password of 12–128 characters. Check the local database configuration; retry if credentials changed concurrently.",
  );
  process.exitCode = 1;
} finally {
  await client?.close();
}
