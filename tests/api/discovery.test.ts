import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { createServer, type Server } from "node:http";
import { MongoClient, ObjectId } from "mongodb";
import { createApp } from "../../apps/api/src/app.js";
const databaseName = process.env.MONGODB_DB!;
assert.match(databaseName, /^nutdeli_test(?:_|$)/);
const client = new MongoClient(process.env.MONGODB_URI!);
let server: Server, origin: string;
const categoryId = new ObjectId().toHexString();
const otherId = new ObjectId().toHexString();
before(async () => {
  await client.connect();
  server = createServer(
    createApp(client.db(databaseName), { webOrigin: process.env.WEB_ORIGIN! }),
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
beforeEach(async () => {
  const db = client.db(databaseName);
  await Promise.all(
    ["products", "categories"].map((name) =>
      db.collection(name).deleteMany({}),
    ),
  );
  await db.collection("categories").insertMany([
    {
      _id: new ObjectId(categoryId),
      name: "Hạt",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      _id: new ObjectId(otherId),
      name: "Granola",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ]);
  await db.collection("products").insertMany(
    Array.from({ length: 32 }, (_, i) => ({
      _id: new ObjectId(i.toString(16).padStart(24, "0")),
      name: "Hạt " + String(i).padStart(2, "0"),
      categoryId: i < 30 ? categoryId : otherId,
      description: "PRIVATE DESCRIPTION",
      status: i === 31 ? "hidden" : "published",
      priceFrom: i * 1000,
      variants: [
        {
          id: "cheap",
          label: "Nhỏ",
          price: i * 1000,
          active: true,
          mode: "in-stock",
          inventoryBalance: 0,
        },
        {
          id: "expensive",
          label: "Lớn",
          price: 100000,
          active: true,
          mode: "in-stock",
          inventoryBalance: 10,
        },
        { id: "private", price: 1, active: false },
      ],
      gallery: [{ id: "a".repeat(32), width: 20, height: 20 }],
      thumbnailId: "a".repeat(32),
      createdAt: new Date(100000 - i),
      updatedAt: new Date(),
      revision: 0,
    })),
  );
});
async function list(query = "") {
  const response = await fetch(origin + "/api/products?" + query);
  assert.equal(response.status, 200, query);
  return response.json();
}
test("Customers combine criteria and price ordering globally before paging using the lowest active price including zero stock", async () => {
  const page = await list(
    `q=HẠT&categoryId=${categoryId}&minPrice=20000&maxPrice=29000&sort=price-desc&limit=3&page=2`,
  );
  assert.deepEqual(
    page.items.map((item: { name: string }) => item.name),
    ["Hạt 26", "Hạt 25", "Hạt 24"],
  );
  assert.equal(page.total, 10);
  assert.equal(page.totalPages, 4);
  const ten = await list(
    `categoryId=${categoryId}&minPrice=20000&maxPrice=29000&limit=20&sort=price-asc`,
  );
  assert.equal(ten.items.length, 10);
  assert.equal(ten.totalPages, 1);
  assert.equal(ten.items[0].priceFrom, 20000);
  assert.deepEqual(Object.keys(ten.items[0]).sort(), [
    "categoryId",
    "id",
    "name",
    "priceFrom",
    "thumbnail",
  ]);
  const trap = await list("minPrice=80000&maxPrice=120000");
  assert.deepEqual(trap.items, []);
  assert.equal(trap.total, 0);
  assert.equal(trap.totalPages, 0);
});
test("Public search treats regex metacharacters literally and validates every scalar criterion", async () => {
  const db = client.db(databaseName);
  await db
    .collection("products")
    .updateOne(
      { _id: new ObjectId("000000000000000000000000") },
      { $set: { name: "Literal .+[]()\\ (?i)" } },
    );
  for (const q of [".", "+", "[", "]", "(", ")", "\\", "(?i)"]) {
    const page = await list("q=" + encodeURIComponent(q));
    assert.equal(page.total, 1, q);
    assert.equal(page.items[0].name, "Literal .+[]()\\ (?i)");
  }
  for (const query of [
    "limit=0",
    "limit=-1",
    "limit=1.5",
    "limit=101",
    "limit=all",
    "limit=1&limit=2",
    "page=0",
    "page=-1",
    "page=1.5",
    "page=x",
    "page=9007199254740999",
    "page=1000002&limit=1",
    "page=1&page=2",
    "q=x&q=y",
    "q[$ne]=x",
    "q=" + "x".repeat(161),
    "categoryId=x",
    "categoryId=a&categoryId=b",
    "minPrice=-1",
    "minPrice=1.5",
    "minPrice=NaN",
    "minPrice=1000000001",
    "minPrice=9007199254740999",
    "minPrice=1&minPrice=2",
    "maxPrice=1&maxPrice=2",
    "minPrice[$gt]=1",
    "minPrice=2&maxPrice=1",
    "sort=name-asc",
    "sort=price-asc&sort=newest",
    "status=draft",
  ]) {
    const response = await fetch(origin + "/api/products?" + query);
    assert.equal(response.status, 400, query);
    assert.equal((await response.json()).error.code, "INVALID_CATALOG_INPUT");
  }
});
test("Public categories are independently searched and bounded with a positive summary DTO", async () => {
  const db = client.db(databaseName);
  await db.collection("categories").insertMany(
    Array.from({ length: 27 }, (_, i) => ({
      name: "Danh mục " + String(i).padStart(2, "0"),
      createdAt: new Date(),
      updatedAt: new Date(),
      privateNote: "private",
    })),
  );
  const response = await fetch(
    origin + "/api/categories?q=Danh&limit=20&page=2",
  );
  assert.equal(response.status, 200);
  const page = await response.json();
  assert.equal(page.total, 27);
  assert.equal(page.items.length, 7);
  assert.equal(page.totalPages, 2);
  assert.equal(page.items[0].name, "Danh mục 20");
  assert.deepEqual(Object.keys(page.items[0]).sort(), ["id", "name"]);
});

test("Default and maximum limits, tied ordering, partial pages and beyond-end results remain bounded", async () => {
  const first = await list();
  assert.equal(first.limit, 24);
  assert.equal(first.items.length, 24);
  assert.equal(first.total, 31);
  const last = await list("page=2");
  assert.equal(last.items.length, 7);
  assert.equal(last.totalPages, 2);
  const beyond = await list("page=9");
  assert.deepEqual(beyond.items, []);
  assert.equal(beyond.page, 9);
  const db = client.db(databaseName);
  await db
    .collection("products")
    .updateMany({}, { $set: { createdAt: new Date(0), priceFrom: 20000 } });
  const asc = await list("sort=price-asc&limit=2");
  assert.deepEqual(
    asc.items.map((item: { name: string }) => item.name),
    ["Hạt 00", "Hạt 01"],
  );
  const desc = await list("sort=price-desc&limit=2");
  assert.deepEqual(
    desc.items.map((item: { name: string }) => item.name),
    ["Hạt 30", "Hạt 29"],
  );
  const newest = await list("limit=2");
  assert.deepEqual(
    newest.items.map((item: { name: string }) => item.name),
    ["Hạt 30", "Hạt 29"],
  );
  const template = await db
    .collection("products")
    .findOne({ status: "published" });
  assert.ok(template);
  const { _id, ...fields } = template;
  void _id;
  await db
    .collection("products")
    .insertMany(
      Array.from({ length: 75 }, (_, i) => ({ ...fields, name: "Extra " + i })),
    );
  const capped = await list("limit=100");
  assert.equal(capped.items.length, 100);
  assert.equal(capped.limit, 100);
  assert.equal(capped.total, 106);
  assert.equal(capped.totalPages, 2);
  const final = await list("page=2&limit=100");
  assert.equal(final.items.length, 6);
  for (const query of [
    "limit=0",
    "limit=1&limit=2",
    "page=0",
    "q=x&q=y",
    "q[$ne]=x",
  ]) {
    assert.equal(
      (await fetch(origin + "/api/categories?" + query)).status,
      400,
      query,
    );
  }
});
