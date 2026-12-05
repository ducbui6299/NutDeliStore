import { createHmac, randomBytes } from "node:crypto";
import { hash, verify } from "argon2";
import { z } from "zod";
import { PASSWORD_OPTIONS, usernameSchema } from "./provision.js";
import {
  authRepository,
  IDLE_MS,
  ABSOLUTE_MS,
  ACCOUNT_IP_LIMIT,
  IP_LIMIT,
  type SessionRecord,
} from "./repository.js";

export function authService(
  repository: ReturnType<typeof authRepository>,
  options: { secret: string; now: () => number },
) {
  const digest = (value: string) =>
    createHmac("sha256", options.secret).update(value).digest("hex");
  let dummyHash: Promise<string> | undefined;
  const loginSchema = z
    .object({ username: usernameSchema, password: z.string().min(1).max(128) })
    .strict();
  return {
    async login(input: unknown, ip: string, previousToken: string | null) {
      await repository.ready();
      const parsed = loginSchema.safeParse(input);
      const username = parsed.success ? parsed.data.username : "invalid";
      const at = options.now();
      const accountKey = digest(`account:${ip}:${username}`);
      // Reserve atomically before expensive verification so concurrent guesses
      // cannot all pass a read-then-write limit. Success releases its reservation.
      const [accountCount, ipCount] = await Promise.all([
        repository.countAttempt(accountKey, at),
        repository.countAttempt(digest(`ip:${ip}`), at),
      ]);
      if (accountCount > ACCOUNT_IP_LIMIT || ipCount > IP_LIMIT)
        return { kind: "limited" as const };
      const admin = parsed.success
        ? await repository.findAdminByUsername(username)
        : null;
      const passwordHash =
        admin?.passwordHash ??
        (await (dummyHash ??= hash(randomBytes(32), PASSWORD_OPTIONS)));
      const matches = await verify(
        passwordHash,
        parsed.success ? parsed.data.password : "invalid",
      );
      if (!admin || !matches || !parsed.success)
        return { kind: "invalid" as const };
      await repository.releaseSuccessfulAttempt(accountKey, at);
      // Keep the exact version whose hash was verified. Concurrent password
      // reset/logout invalidates a late login rather than blessing its old hash.
      const token = randomBytes(32).toString("hex");
      const csrfToken = randomBytes(32).toString("hex");
      if (previousToken) await repository.deleteSession(digest(previousToken));
      await repository.insertSession({
        _id: digest(token),
        adminId: admin._id,
        authVersion: admin.authVersion,
        csrfToken,
        createdAt: new Date(at),
        lastSeenAt: new Date(at),
        expiresAt: new Date(at + IDLE_MS),
      });
      return {
        kind: "success" as const,
        token,
        csrfToken,
        username: admin.username,
      };
    },
    async authorize(token: string | null) {
      await repository.ready();
      const at = options.now();
      const session = token
        ? await repository.findSession(digest(token))
        : null;
      const admin = session
        ? await repository.findAdminById(session.adminId)
        : null;
      if (
        !session ||
        !admin ||
        admin.authVersion !== session.authVersion ||
        at - session.lastSeenAt.getTime() >= IDLE_MS ||
        at - session.createdAt.getTime() >= ABSOLUTE_MS
      ) {
        if (session) await repository.deleteSession(session._id);
        return null;
      }
      return { admin, session };
    },
    async touch(session: SessionRecord) {
      const at = options.now();
      return repository.touchSession(
        session._id,
        new Date(at),
        new Date(
          Math.min(at + IDLE_MS, session.createdAt.getTime() + ABSOLUTE_MS),
        ),
      );
    },
    async changePassword(adminId: string, authVersion: number, input: unknown) {
      const parsed = z
        .object({
          currentPassword: z.string().min(1).max(128),
          newPassword: z.string().min(12).max(128),
        })
        .strict()
        .safeParse(input);
      if (!parsed.success) return { kind: "invalid" as const };
      const admin = await repository.findAdminById(adminId);
      if (!admin || admin.authVersion !== authVersion)
        return { kind: "expired" as const };
      if (!(await verify(admin.passwordHash, parsed.data.currentPassword)))
        return { kind: "incorrect" as const };
      const passwordHash = await hash(
        parsed.data.newPassword,
        PASSWORD_OPTIONS,
      );
      // Compare the version captured before verification. A reset/logout racing
      // Argon2 must not let an older password overwrite newer credentials.
      const replaced = await repository.replacePassword(
        adminId,
        admin.authVersion,
        passwordHash,
      );
      return { kind: replaced ? ("success" as const) : ("expired" as const) };
    },
    async logout(adminId: string) {
      // Single-admin policy: log out all sessions. Version invalidation also
      // protects against login/reset races, while touches never recreate rows.
      await repository.revokeAdminSessions(adminId);
    },
  };
}
