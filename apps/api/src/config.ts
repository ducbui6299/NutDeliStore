import { z } from "zod";
import path from "node:path";
const schema = z.object({
  MONGODB_URI: z
    .string()
    .startsWith("mongodb://")
    .refine((value) => {
      try {
        return Boolean(new URL(value).username && new URL(value).password);
      } catch {
        return false;
      }
    }, "Authenticated database URI required"),
  MONGODB_DB: z.string().regex(/^nutdeli(?:_[a-z0-9_]+)?$/),
  API_PORT: z.coerce.number().int().min(1024).max(65535),
  WEB_ORIGIN: z.url().refine((value) => new URL(value).origin === value),
  SESSION_SECRET: z.string().min(32),
  COOKIE_SECURE: z.enum(["true", "false"]),
  UPLOAD_DIR: z
    .string()
    .min(1)
    .refine(path.isAbsolute, "Absolute persistent media directory required"),
});
export function loadConfig(environment: NodeJS.ProcessEnv = process.env) {
  const result = schema.safeParse(environment);
  if (!result.success)
    throw new Error(
      "Invalid environment configuration: " +
        [...new Set(result.error.issues.map((issue) => issue.path[0]))].join(
          ", ",
        ),
    );
  const value = result.data;
  const origin = new URL(value.WEB_ORIGIN);
  if (
    value.COOKIE_SECURE === "false" &&
    (origin.protocol !== "http:" ||
      !["127.0.0.1", "localhost", "[::1]"].includes(origin.hostname))
  )
    throw new Error("Insecure cookies require a loopback frontend origin");
  return {
    mongoUri: value.MONGODB_URI,
    databaseName: value.MONGODB_DB,
    port: value.API_PORT,
    webOrigin: value.WEB_ORIGIN,
    sessionSecret: value.SESSION_SECRET,
    cookieSecure: value.COOKIE_SECURE === "true",
    uploadDir: path.resolve(value.UPLOAD_DIR),
  };
}
