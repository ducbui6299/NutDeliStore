import { MongoClient } from "mongodb";
export async function connectDatabase(uri: string, databaseName: string) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  try {
    await client.connect();
    const database = client.db(databaseName);
    await database.command({ ping: 1 });
    const hello = await database.admin().command({ hello: 1 });
    if (!hello.setName || !hello.isWritablePrimary)
      throw new Error("Writable replica set required");
    return { client, database };
  } catch {
    await client.close();
    throw new Error(
      "Cannot connect to authenticated project MongoDB replica set",
    );
  }
}
