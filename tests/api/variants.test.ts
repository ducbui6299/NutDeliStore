import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { createServer, type Server } from "node:http";
import { MongoClient } from "mongodb";
import { hash, argon2id } from "argon2";
import { createApp } from "../../apps/api/src/app.js";
const databaseName = process.env.MONGODB_DB!;
assert.match(databaseName, /^nutdeli_test(?:_|$)/);
const client = new MongoClient(process.env.MONGODB_URI!);
let server: Server;
let origin: string;
let cookie: string;
let csrf: string;
before(async () => {
  await client.connect();
  const database = client.db(databaseName);
  await database
    .collection<{ _id: string; [key: string]: unknown }>("admins")
    .replaceOne(
      { _id: "owner" },
      {
        username: "catalog-owner",
        passwordHash: await hash("catalog-test-password", { type: argon2id }),
        authVersion: 1,
      },
      { upsert: true },
    );
  server = createServer(
    createApp(database, { webOrigin: process.env.WEB_ORIGIN! }),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  origin = "http://127.0.0.1:" + address.port;
});
beforeEach(async () => {
  const db = client.db(databaseName);
  await Promise.all([
    db.collection("categories").deleteMany({}),
    db.collection("products").deleteMany({}),
    db.collection("adminLoginAttempts").deleteMany({}),
  ]);
  const response = await fetch(origin + "/api/admin/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: process.env.WEB_ORIGIN!,
      "X-CSRF-Token": "login",
    },
    body: JSON.stringify({
      username: "catalog-owner",
      password: "catalog-test-password",
    }),
  });
  assert.equal(response.status, 200);
  cookie = response.headers.get("set-cookie")!.split(";")[0]!;
  csrf = (await response.json()).csrfToken;
});
after(async () => {
  if (server)
    await new Promise<void>((resolve) => server.close(() => resolve()));
  await client.close();
});
async function request(
  path: string,
  method = "GET",
  body?: unknown,
  extra: Record<string, string> = {},
) {
  return fetch(origin + "/api/admin" + path, {
    method,
    headers: {
      Cookie: cookie,
      Origin: process.env.WEB_ORIGIN!,
      "X-CSRF-Token": csrf,
      "Content-Type": "application/json",
      ...extra,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
async function productFixture() {
  const category = await (
    await request("/categories", "POST", { name: "Hạt" })
  ).json();
  return (
    await request("/products", "POST", {
      name: "Hạnh nhân",
      description: "Giữ mô tả",
      categoryId: category.id,
    })
  ).json();
}
const stocked = {
  label: "Túi 250g",
  price: 65000,
  active: true,
  mode: "in-stock",
  stock: 3,
};
test("Admin adds, reloads and edits a stable in-stock variant; zero stock remains unavailable", async () => {
  const product = await productFixture();
  assert.equal(product.revision, 0);
  const response = await request(
    "/products/" + product.id + "/variants",
    "POST",
    { revision: 0, ...stocked },
  );
  assert.equal(response.status, 201);
  const saved = await response.json();
  assert.equal(saved.priceFrom, 65000);
  assert.equal(saved.revision, 1);
  assert.match(saved.variants[0].id, /^[a-f0-9]{24}$/);
  const variantId = saved.variants[0].id;
  const changed = await request(
    "/products/" + product.id + "/variants/" + variantId,
    "PATCH",
    { revision: 1, ...stocked, label: "Hũ 250g", price: 70000, stock: 0 },
  );
  assert.equal(changed.status, 200);
  const loaded = await (await request("/products/" + product.id)).json();
  assert.equal(loaded.description, "Giữ mô tả");
  assert.deepEqual(loaded.variants[0], {
    id: variantId,
    label: "Hũ 250g",
    price: 70000,
    active: true,
    mode: "in-stock",
    stock: 0,
    available: false,
  });
  assert.equal(loaded.priceFrom, 70000);
});

test("Mode changes and hiding preserve identity and inventory while exposing no preorder stock", async () => {
  const product = await productFixture();
  const path = "/products/" + product.id;
  let saved = await (
    await request(path + "/variants", "POST", { revision: 0, ...stocked })
  ).json();
  const id = saved.variants[0].id;
  const pre = {
    label: "Túi đặt trước",
    price: 80000,
    active: true,
    mode: "pre-order",
    preparationEstimate: "3–5 ngày",
  };
  saved = await (
    await request(path + "/variants/" + id, "PATCH", {
      revision: saved.revision,
      ...pre,
    })
  ).json();
  assert.deepEqual(saved.variants[0], { id, ...pre, available: true });
  assert.equal(JSON.stringify(saved).includes("inventoryBalance"), false);
  saved = await (
    await request(path + "/variants/" + id, "PATCH", {
      revision: saved.revision,
      ...pre,
      active: false,
    })
  ).json();
  assert.equal(saved.priceFrom, null);
  assert.equal(saved.variants[0].id, id);
  assert.equal(saved.variants[0].available, false);
  const restored = {
    label: stocked.label,
    price: stocked.price,
    active: stocked.active,
    mode: stocked.mode,
  };
  saved = await (
    await request(path + "/variants/" + id, "PATCH", {
      revision: saved.revision,
      ...restored,
    })
  ).json();
  assert.equal(saved.variants[0].stock, 3);
  assert.equal(saved.variants[0].id, id);
  assert.equal((await request(path + "/variants/" + id, "DELETE")).status, 404);
});
test("All active prices including zero-stock variants determine from-price atomically; stale forms conflict", async () => {
  const product = await productFixture();
  const path = "/products/" + product.id;
  let saved = await (
    await request(path + "/variants", "POST", {
      revision: 0,
      ...stocked,
      stock: 0,
      price: 20000,
    })
  ).json();
  const first = saved.variants[0].id;
  saved = await (
    await request(path + "/variants", "POST", {
      revision: 1,
      ...stocked,
      label: "Hũ",
      price: 100000,
    })
  ).json();
  assert.equal(saved.priceFrom, 20000);
  const stale = await request(path + "/variants/" + first, "PATCH", {
    revision: 1,
    ...stocked,
    price: 1,
  });
  assert.equal(stale.status, 409);
  const results = await Promise.all(
    [30000, 40000].map((price) =>
      request(path + "/variants/" + first, "PATCH", {
        revision: 2,
        ...stocked,
        price,
        stock: 0,
      }),
    ),
  );
  assert.deepEqual(
    results.map((response) => response.status).sort(),
    [200, 409],
  );
  saved = await (await request(path)).json();
  assert.equal(saved.revision, 3);
  assert.equal(saved.variants[0].stock, 0);
  assert.ok([30000, 40000].includes(saved.priceFrom));
  await request(path, "PATCH", { description: "Mô tả mới" });
  assert.equal(
    (
      await request(path + "/variants/" + first, "PATCH", {
        revision: 3,
        ...stocked,
      })
    ).status,
    409,
  );
  saved = await (await request(path)).json();
  assert.equal(saved.description, "Mô tả mới");
  assert.equal(saved.variants.length, 2);
});
test("Variant configuration rejects malformed and out-of-range data and requires owner CSRF/origin", async () => {
  const product = await productFixture();
  const path = "/products/" + product.id + "/variants";
  for (const change of [
    { price: "65000" },
    { price: 1.5 },
    { price: -1 },
    { price: 1000000001 },
    { price: null },
    { stock: "3" },
    { stock: -1 },
    { stock: 0.5 },
    { stock: 1000001 },
    { stock: null },
    { label: " " },
    { label: "a".repeat(161) },
    { active: "true" },
    { mode: "custom" },
    { revision: -1 },
    { revision: 0.5 },
    { revision: "0" },
    { inventoryBalance: 100 },
    { id: "injected" },
    { mode: "pre-order", preparationEstimate: "3 ngày" },
  ])
    assert.equal(
      (await request(path, "POST", { revision: 0, ...stocked, ...change }))
        .status,
      400,
      JSON.stringify(change),
    );
  const pre = {
    revision: 0,
    label: "Hũ",
    price: 0,
    active: true,
    mode: "pre-order",
  };
  for (const preparationEstimate of [undefined, " ", 9, "a".repeat(241)])
    assert.equal(
      (await request(path, "POST", { ...pre, preparationEstimate })).status,
      400,
    );
  assert.equal(
    (
      await fetch(origin + "/api/admin" + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision: 0, ...stocked }),
      })
    ).status,
    401,
  );
  const rejectedHeaders: Record<string, string>[] = [
    { "X-CSRF-Token": "" },
    { "X-CSRF-Token": "wrong" },
    { Origin: "http://untrusted.invalid" },
  ];
  for (const headers of rejectedHeaders)
    assert.equal(
      (await request(path, "POST", { revision: 0, ...stocked }, headers))
        .status,
      403,
    );
  assert.equal(
    (await request(path, "POST", { ...pre, preparationEstimate: "2 ngày" }))
      .status,
    201,
  );
  const loaded = await (await request("/products/" + product.id)).json();
  assert.equal(loaded.priceFrom, 0);
  assert.equal(loaded.variants.length, 1);
  assert.equal(loaded.variants[0].stock, undefined);
});

test("A stale admin form cannot overwrite a subsequent checkout stock deduction", async () => {
  const product = await productFixture();
  const path = "/products/" + product.id;
  const saved = await (
    await request(path + "/variants", "POST", { revision: 0, ...stocked })
  ).json();
  // Arrange the state produced by a future inventory writer participating in Product revisions.
  const { ObjectId } = await import("mongodb");
  await client
    .db(databaseName)
    .collection("products")
    .updateOne(
      { _id: new ObjectId(product.id), revision: 1 },
      { $inc: { "variants.0.inventoryBalance": -1, revision: 1 } },
    );
  const response = await request(
    path + "/variants/" + saved.variants[0].id,
    "PATCH",
    { revision: 1, ...stocked, label: "Nhãn từ form cũ" },
  );
  assert.equal(response.status, 409);
  const loaded = await (await request(path)).json();
  assert.equal(loaded.variants[0].stock, 2);
  assert.equal(loaded.variants[0].label, "Túi 250g");
});
