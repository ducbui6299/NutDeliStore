import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { createServer, type Server } from "node:http";
import { MongoClient, ObjectId } from "mongodb";
import { createApp } from "../../apps/api/src/app.js";
const name = process.env.MONGODB_DB!;
assert.match(name, /^nutdeli_test(?:_|$)/);
const client = new MongoClient(process.env.MONGODB_URI!);
const id = new ObjectId();
const stocked = "a".repeat(32),
  preorder = "b".repeat(32);
let server: Server, origin: string;
before(async () => {
  await client.connect();
  server = createServer(
    createApp(client.db(name), { webOrigin: process.env.WEB_ORIGIN! }),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  origin = "http://127.0.0.1:" + address.port;
});
beforeEach(async () => {
  await client.db(name).collection("products").deleteMany({});
  await client
    .db(name)
    .collection("products")
    .insertOne({
      _id: id,
      name: "Hạnh nhân",
      status: "published",
      variants: [
        {
          id: stocked,
          label: "250 g",
          price: 25000,
          active: true,
          mode: "in-stock",
          inventoryBalance: 5,
        },
        {
          id: preorder,
          label: "500 g",
          price: 40000,
          active: true,
          mode: "pre-order",
          inventoryBalance: 777,
          preparationEstimate: "2–3 ngày",
        },
      ],
    });
  await client
    .db(name)
    .collection<{ _id: string; [key: string]: unknown }>("settings")
    .replaceOne(
      { _id: "shop" },
      { _id: "shop", shopName: "Hạt lành", shippingFee: 30000 },
      { upsert: true },
    );
});
after(async () => {
  if (server)
    await new Promise<void>((resolve) => server.close(() => resolve()));
  await client.close();
});
const lines = () => [
  { productId: id.toHexString(), variantId: stocked, quantity: 2 },
  { productId: id.toHexString(), variantId: preorder, quantity: 1 },
];
async function quote(body: unknown) {
  return fetch(origin + "/api/cart/quote", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
test("Guest quote uses current server prices and one fee for mixed goods, without reserving inventory", async () => {
  const response = await quote({ lines: lines() });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.subtotal, 90000);
  assert.equal(result.shippingFee, 30000);
  assert.equal(result.grandTotal, 120000);
  assert.equal(result.deliveryTogether, true);
  assert.equal(result.lines[1].preparationEstimate, "2–3 ngày");
  assert.equal(JSON.stringify(result).includes("inventoryBalance"), false);
  assert.equal("stock" in result.lines[1], false);
  assert.equal(
    (await quote({ lines: [{ ...lines()[0], quantity: 5 }] })).status,
    200,
  );
});

test("Quote identity is canonical, price and fee changes cannot offset, and inventory counts do not change economics", async () => {
  const first = await (await quote({ lines: lines() })).json();
  const reordered = await (await quote({ lines: lines().reverse() })).json();
  assert.equal(first.fingerprint, reordered.fingerprint);
  await client
    .db(name)
    .collection("products")
    .updateOne({ _id: id }, { $set: { "variants.0.inventoryBalance": 100 } });
  assert.equal(
    (await (await quote({ lines: lines() })).json()).fingerprint,
    first.fingerprint,
  );
  await client
    .db(name)
    .collection("products")
    .updateOne({ _id: id }, { $set: { "variants.0.price": 30000 } });
  await client
    .db(name)
    .collection<{ _id: string; shippingFee: number }>("settings")
    .updateOne({ _id: "shop" }, { $set: { shippingFee: 20000 } });
  const changed = await (await quote({ lines: lines() })).json();
  assert.equal(changed.grandTotal, 120000);
  assert.equal(changed.lines[0].unitPrice, 30000);
  assert.notEqual(changed.fingerprint, first.fingerprint);
  await client
    .db(name)
    .collection("products")
    .updateOne(
      { _id: id },
      { $set: { "variants.1.preparationEstimate": "5 ngày" } },
    );
  assert.notEqual(
    (await (await quote({ lines: lines() })).json()).fingerprint,
    changed.fingerprint,
  );
});
test("Quote rejects client money, ambiguous selections and every invalid quantity or identifier", async () => {
  const line = lines()[0]!;
  for (const body of [
    null,
    {},
    { lines: [] },
    { lines: lines(), grandTotal: 1 },
    { lines: [{ ...line, unitPrice: 1 }] },
    { lines: [line, line] },
    { lines: Array.from({ length: 51 }, () => line) },
    ...[0, -1, 1.5, 1001, Number.MAX_SAFE_INTEGER, "2", null].map(
      (quantity) => ({ lines: [{ ...line, quantity }] }),
    ),
    { lines: [{ ...line, productId: "bad" }] },
    { lines: [{ ...line, variantId: "$ne" }] },
  ]) {
    assert.equal((await quote(body)).status, 400);
  }
});
test("Unavailable or hidden lines get actionable errors without leaking inventory or silently substituting", async () => {
  const excessive = await quote({ lines: [{ ...lines()[0], quantity: 6 }] });
  assert.equal(excessive.status, 409);
  assert.equal((await excessive.json()).issues[0].code, "INSUFFICIENT_STOCK");
  await client
    .db(name)
    .collection("products")
    .updateOne({ _id: id }, { $set: { "variants.0.active": false } });
  let response = await quote({ lines: lines() });
  assert.equal(response.status, 409);
  assert.equal((await response.json()).issues[0].variantId, stocked);
  await client
    .db(name)
    .collection("products")
    .updateOne({ _id: id }, { $set: { status: "hidden" } });
  response = await quote({ lines: lines() });
  assert.equal(response.status, 409);
  const result = await response.json();
  assert.equal(result.issues.length, 2);
  assert.equal(JSON.stringify(result).includes("777"), false);
});
test("Largest supported cart amounts remain integer VND and missing settings never guesses a fee", async () => {
  await client
    .db(name)
    .collection("products")
    .updateOne({ _id: id }, { $set: { "variants.1.price": 1000000000 } });
  const response = await quote({ lines: [{ ...lines()[1], quantity: 1000 }] });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).grandTotal, 1000000030000);
  await client.db(name).collection("settings").deleteMany({});
  assert.equal((await quote({ lines: lines() })).status, 503);
});

test("The same variant cannot be repeated under a different Product identity", async () => {
  const line = lines()[0]!;
  assert.equal(
    (
      await quote({
        lines: [line, { ...line, productId: new ObjectId().toHexString() }],
      })
    ).status,
    400,
  );
});
