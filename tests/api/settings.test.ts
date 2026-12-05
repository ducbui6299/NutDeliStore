import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { MongoClient } from "mongodb";
import { createServer, type Server } from "node:http";
import { createApp } from "../../apps/api/src/app.js";
const databaseName = process.env.MONGODB_DB!;
assert.match(
  databaseName,
  /^nutdeli_test(?:_|$)/,
  "Tests require a dedicated test database",
);
const client = new MongoClient(process.env.MONGODB_URI!);
let server: Server;
let origin: string;
before(async () => {
  await client.connect();
  await client
    .db(databaseName)
    .collection<{ _id: string; [key: string]: unknown }>("settings")
    .replaceOne(
      { _id: "shop" },
      {
        _id: "shop",
        shopName: "Hạt lành kiểm thử",
        logoUrl: null,
        shippingFee: 30000,
        internalNote: "private-owner-data",
      },
      { upsert: true },
    );
  server = createServer(
    createApp(client.db(databaseName), { webOrigin: "http://127.0.0.1:3000" }),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  origin = "http://127.0.0.1:" + address.port;
});
after(async () => {
  if (server)
    await new Promise<void>((resolve) => server.close(() => resolve()));
  await client.close();
});
test("public settings expose the database shop name and only public fields", async () => {
  const response = await fetch(origin + "/api/settings");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    shopName: "Hạt lành kiểm thử",
    logoUrl: null,
    shippingFee: 30000,
  });
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
});
