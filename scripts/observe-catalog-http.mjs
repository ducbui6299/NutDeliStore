// Read-only measurements through the actual compiled HTTP application.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { MongoClient } from "mongodb";
import { createApp } from "../apps/api/dist/app.js";
if (!/^nutdeli_test(?:_|$)/.test(process.env.MONGODB_DB ?? ""))
  throw new Error("An isolated test database is required");
const client = new MongoClient(process.env.MONGODB_URI);
let server;
try {
  await client.connect();
  server = createServer(
    createApp(client.db(process.env.MONGODB_DB), {
      webOrigin: process.env.WEB_ORIGIN,
    }),
  );
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = "http://127.0.0.1:" + server.address().port;
  for (const query of [
    "",
    "?limit=20",
    "?limit=100",
    "?limit=20&page=6",
    "?limit=20&q=never-matches-acceptance",
    "?limit=0",
  ]) {
    const response = await fetch(origin + "/api/products" + query);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (query === "?limit=0") {
      assert.equal(response.status, 400);
      console.log(
        JSON.stringify({ query, status: response.status, bytes: bytes.length }),
      );
      continue;
    }
    assert.equal(response.status, 200);
    const page = JSON.parse(bytes.toString("utf8"));
    assert.ok(page.items.length <= page.limit && page.limit <= 100);
    assert.ok(
      page.items.every(
        (item) =>
          ![
            "description",
            "variants",
            "revision",
            "inventoryBalance",
            "status",
          ].some((key) => key in item),
      ),
    );
    console.log(
      JSON.stringify({
        query: query || "default",
        status: response.status,
        bytes: bytes.length,
        items: page.items.length,
        page: page.page,
        limit: page.limit,
        total: page.total,
        totalPages: page.totalPages,
      }),
    );
  }
} finally {
  if (server) await new Promise((resolve) => server.close(resolve));
  await client.close();
}
