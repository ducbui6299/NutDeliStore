import { loadConfig } from "./config.js";
import { connectDatabase } from "./database.js";
import { createApp } from "./app.js";
try {
  const config = loadConfig();
  const { client, database } = await connectDatabase(
    config.mongoUri,
    config.databaseName,
  );
  const server = createApp(database, {
    webOrigin: config.webOrigin,
    uploadDir: config.uploadDir,
    sessionSecret: config.sessionSecret,
    cookieSecure: config.cookieSecure,
  }).listen(config.port, "127.0.0.1", () =>
    console.log("NutDeli API listening on loopback port " + config.port),
  );
  server.on("error", () => {
    console.error("API could not listen on the configured port");
    void client.close();
    process.exitCode = 1;
  });
  for (const signal of ["SIGINT", "SIGTERM"] as const)
    process.on(signal, () => {
      server.close(() => {
        void client.close().then(() => process.exit(0));
      });
    });
} catch (error) {
  console.error(error instanceof Error ? error.message : "API startup failed");
  process.exitCode = 1;
}
