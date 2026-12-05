import { argon2id, hash } from "argon2";
import type { Db } from "mongodb";
import { z } from "zod";
import { authRepository } from "./repository.js";
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9._@-]{2,79}$/);
export const provisionSchema = z
  .object({ username: usernameSchema, password: z.string().min(12).max(128) })
  .strict();
export const PASSWORD_OPTIONS = {
  type: argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 1,
} as const;

/** Create once; subsequent demo/setup runs must never replace an owner's password. */
export async function provisionAdmin(database: Db, credentials: unknown) {
  const parsed = provisionSchema.safeParse(credentials);
  if (!parsed.success)
    throw new Error(
      "Invalid private admin credentials: username 3–80 characters; password 12–128 characters required",
    );
  const repository = authRepository(database);
  await repository.ready();
  if (await repository.findAdminById("owner"))
    throw new Error(
      "Admin already provisioned; existing credentials preserved",
    );
  const passwordHash = await hash(parsed.data.password, PASSWORD_OPTIONS);
  await repository.createAdmin({
    _id: "owner",
    username: parsed.data.username,
    passwordHash,
    authVersion: 1,
  });
}
