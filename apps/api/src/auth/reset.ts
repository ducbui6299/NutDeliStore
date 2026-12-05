import { hash } from "argon2";
import type { Db } from "mongodb";
import { authRepository } from "./repository.js";
import { PASSWORD_OPTIONS, provisionSchema } from "./provision.js";

/** Deliberate recovery only: never creates an owner or changes their username. */
export async function resetAdminPassword(database: Db, input: unknown) {
  const parsed = provisionSchema.safeParse(input);
  if (!parsed.success) throw new Error("Invalid reset credentials");
  const repository = authRepository(database);
  await repository.ready();
  const admin = await repository.findAdminById("owner");
  if (!admin || admin.username !== parsed.data.username)
    throw new Error("Reset owner not found");
  const passwordHash = await hash(parsed.data.password, PASSWORD_OPTIONS);
  if (
    !(await repository.replacePassword(
      admin._id,
      admin.authVersion,
      passwordHash,
    ))
  )
    throw new Error("Credentials changed during reset; retry deliberately");
}
