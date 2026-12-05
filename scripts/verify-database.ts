import assert from "node:assert/strict";
import { MongoClient } from "mongodb";
import { randomUUID } from "node:crypto";
import { loadConfig } from "../apps/api/src/config.js";
import { connectDatabase } from "../apps/api/src/database.js";
const config = loadConfig();
const { client, database } = await connectDatabase(
  config.mongoUri,
  config.databaseName,
);
const probe = database.collection<{ _id: string }>("_connection_checks");
const id = randomUUID();
try {
  await assert.rejects(client.db("admin").command({ usersInfo: 1 }));
  await assert.rejects(
    client
      .db(config.databaseName === "nutdeli" ? "nutdeli_test" : "nutdeli")
      .listCollections()
      .toArray(),
  );
  const uri = new URL(config.mongoUri);
  uri.username = "";
  uri.password = "";
  const anonymous = new MongoClient(uri.toString());
  try {
    await anonymous.connect();
    await assert.rejects(
      anonymous.db(config.databaseName).collection("settings").findOne({}),
    );
  } finally {
    await anonymous.close();
  }
  await probe.insertOne({ _id: id + "-prepare" });
  const session = client.startSession();
  try {
    await assert.rejects(
      session.withTransaction(async () => {
        await probe.insertOne({ _id: id }, { session });
        throw new Error("deliberate rollback");
      }),
    );
    assert.equal(await probe.countDocuments({ _id: id }), 0);
    await session.withTransaction(async () => {
      await probe.insertOne({ _id: id }, { session });
    });
    assert.equal(await probe.countDocuments({ _id: id }), 1);
  } finally {
    await session.endSession();
  }
  console.log(
    "Verified authenticated scoped access, rejected anonymous/cross-database access, replica set transaction commit and rollback.",
  );
} finally {
  await probe.deleteMany({ _id: { $in: [id, id + "-prepare"] } });
  await client.close();
}
