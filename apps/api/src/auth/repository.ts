import type { Db } from "mongodb";

export interface AdminRecord {
  _id: string;
  username: string;
  passwordHash: string;
  authVersion: number;
}
export interface SessionRecord {
  _id: string;
  adminId: string;
  authVersion: number;
  csrfToken: string;
  createdAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
}
export const IDLE_MS = 30 * 60 * 1000;
export const ABSOLUTE_MS = 8 * 60 * 60 * 1000;
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const ACCOUNT_IP_LIMIT = 5;
export const IP_LIMIT = 30;

export function authRepository(database: Db) {
  const admins = database.collection<AdminRecord>("admins");
  const sessions = database.collection<SessionRecord>("adminSessions");
  const attempts = database.collection<{
    _id: string;
    count: number;
    expiresAt: Date;
  }>("adminLoginAttempts");
  let initialization: Promise<unknown> | undefined;
  const ready = () =>
    (initialization ??= Promise.all([
      admins.createIndex({ username: 1 }, { unique: true }),
      sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      attempts.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    ]));
  return {
    ready,
    findAdminById: (id: string) => admins.findOne({ _id: id }),
    findAdminByUsername: (username: string) => admins.findOne({ username }),
    createAdmin: (admin: AdminRecord) => admins.insertOne(admin),
    findSession: (id: string) => sessions.findOne({ _id: id }),
    deleteSession: (id: string) => sessions.deleteOne({ _id: id }),
    insertSession: (session: SessionRecord) => sessions.insertOne(session),
    async touchSession(id: string, lastSeenAt: Date, expiresAt: Date) {
      // No upsert: delayed requests cannot resurrect a logged-out session.
      const result = await sessions.updateOne(
        { _id: id },
        { $max: { lastSeenAt, expiresAt } },
      );
      return result.matchedCount === 1;
    },
    async replacePassword(
      adminId: string,
      authVersion: number,
      passwordHash: string,
    ) {
      const result = await admins.updateOne(
        { _id: adminId, authVersion },
        { $set: { passwordHash }, $inc: { authVersion: 1 } },
      );
      if (result.matchedCount !== 1) return false;
      await sessions.deleteMany({ adminId });
      return true;
    },
    async revokeAdminSessions(adminId: string) {
      await admins.updateOne({ _id: adminId }, { $inc: { authVersion: 1 } });
      await sessions.deleteMany({ adminId });
    },
    async releaseSuccessfulAttempt(key: string, now: number) {
      await attempts.updateOne(
        {
          _id: `${key}:${Math.floor(now / LOGIN_WINDOW_MS)}`,
          count: { $gt: 0 },
        },
        { $inc: { count: -1 } },
      );
    },
    async countAttempt(key: string, now: number) {
      const window = Math.floor(now / LOGIN_WINDOW_MS);
      const record = await attempts.findOneAndUpdate(
        { _id: `${key}:${window}` },
        {
          $inc: { count: 1 },
          $setOnInsert: { expiresAt: new Date((window + 1) * LOGIN_WINDOW_MS) },
        },
        { upsert: true, returnDocument: "after" },
      );
      return record!.count;
    },
  };
}
