import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { createServer, type Server } from "node:http";
import { randomBytes } from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";
import { hash, argon2id } from "argon2";
import { createApp } from "../../apps/api/src/app.js";
const name = process.env.MONGODB_DB!;
assert.match(name, /^nutdeli_test(?:_|$)/);
const client = new MongoClient(process.env.MONGODB_URI!);
const db = client.db(name);
const productId = new ObjectId(),
  stock = "a".repeat(24),
  other = "b".repeat(32),
  pre = "c".repeat(24);
let server: Server, origin: string, cookie: string, csrf: string;
before(async () => {
  await client.connect();
  await db.collection("admins").deleteMany({});
  await db.collection("admins").insertOne({
    username: "returns-owner",
    passwordHash: await hash("returns-test-password", { type: argon2id }),
    authVersion: 1,
  });
  server = createServer(createApp(db, { webOrigin: process.env.WEB_ORIGIN! }));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  origin = "http://127.0.0.1:" + address.port;
});
beforeEach(async () => {
  for (const collection of ["orders", "products", "adminLoginAttempts"])
    await db.collection(collection).deleteMany({});
  await db.collection("products").insertOne({
    _id: productId,
    name: "Hạnh nhân",
    description: "Hạt sạch",
    categoryId: new ObjectId(),
    status: "published",
    revision: 0,
    gallery: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    variants: [
      {
        id: stock,
        label: "250 g",
        price: 25000,
        active: true,
        mode: "in-stock",
        inventoryBalance: 5,
      },
      {
        id: other,
        label: "1 kg",
        price: 70000,
        active: true,
        mode: "in-stock",
        inventoryBalance: 7,
      },
      {
        id: pre,
        label: "500 g",
        price: 40000,
        active: true,
        mode: "pre-order",
        inventoryBalance: 11,
        preparationEstimate: "2–3 ngày",
      },
    ],
  });
  await db
    .collection<{ _id: string; [key: string]: unknown }>("settings")
    .replaceOne(
      { _id: "shop" },
      { _id: "shop", shopName: "Hạt lành", shippingFee: 30000 },
      { upsert: true },
    );
  const response = await fetch(origin + "/api/admin/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: process.env.WEB_ORIGIN!,
      "X-CSRF-Token": "login",
    },
    body: JSON.stringify({
      username: "returns-owner",
      password: "returns-test-password",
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
async function admin(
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
async function post(path: string, body: unknown) {
  return fetch(origin + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
const line = (variantId: string, quantity = 1) => ({
  productId: productId.toHexString(),
  variantId,
  quantity,
});
async function purchase(
  lines = [line(stock, 2), line(other, 3), line(pre, 4)],
) {
  const quoted = await post("/api/cart/quote", { lines });
  assert.equal(quoted.status, 200);
  const body = {
    lines,
    recipient: {
      name: "Nguyễn An",
      phone: "0901234567",
      address: "12 Đường Mai, phường Bến Thành, TP Hồ Chí Minh",
      note: "Gọi trước",
    },
    acceptedFingerprint: (await quoted.json()).fingerprint,
    attemptKey: randomBytes(32).toString("hex"),
    receiptSecret: randomBytes(32).toString("hex"),
  };
  const response = await post("/api/orders", body);
  assert.equal(response.status, 201);
  const { code } = await response.json();
  const orders = (await (await admin("/orders")).json()).items;
  return {
    id: orders.find((order: { code: string }) => order.code === code)
      .id as string,
    code,
    body,
  };
}
async function product() {
  return await (await admin("/products/" + productId)).json();
}
async function balances() {
  return (await product()).variants.map((v: { stock?: number }) => v.stock);
}
const transition = (
  id: string,
  expectedStatus: string,
  status: string,
  extra = {},
) =>
  admin("/orders/" + id + "/status", "PATCH", {
    expectedStatus,
    status,
    ...extra,
  });
test("Cancel pending and confirmed mixed checkout orders restores both variants of one Product exactly once", async () => {
  for (const source of ["pending", "confirmed"]) {
    const order = await purchase();
    assert.deepEqual(await balances(), [3, 4, undefined]);
    if (source === "confirmed")
      assert.equal(
        (await transition(order.id, "pending", "confirmed")).status,
        200,
      );
    const response = await transition(order.id, source, "cancelled");
    assert.equal(response.status, 200);
    assert.equal((await response.json()).status, "cancelled");
    assert.deepEqual(await balances(), [5, 7, undefined]);
    assert.equal((await transition(order.id, source, "cancelled")).status, 409);
    assert.deepEqual(await balances(), [5, 7, undefined]);
    const retried = await post("/api/orders", order.body);
    assert.equal(retried.status, 200);
    assert.equal((await retried.json()).code, order.code);
  }
});

async function editVariant(id: string, changes: Record<string, unknown>) {
  const current = await product();
  const variant = current.variants.find((v: { id: string }) => v.id === id);
  const { available: _available, id: _id, ...fields } = variant;
  void _available;
  void _id;
  const response = await admin(
    "/products/" + productId + "/variants/" + id,
    "PATCH",
    { revision: current.revision, ...fields, ...changes },
  );
  assert.equal(
    response.status,
    200,
    JSON.stringify(await response.clone().json()),
  );
  return response.json();
}
async function ship(id: string) {
  assert.equal((await transition(id, "pending", "confirmed")).status, 200);
  assert.equal((await transition(id, "confirmed", "shipping")).status, 200);
}
test("Physical return requires explicit true, shipping source, and credits once despite concurrent retries", async () => {
  const order = await purchase();
  await ship(order.id);
  for (const extra of [
    {},
    { physicallyReceived: false },
    { physicallyReceived: "true" },
    { physicallyReceived: 1 },
    { physicallyReceived: null },
  ])
    assert.equal(
      (await transition(order.id, "shipping", "returned", extra)).status,
      400,
    );
  assert.deepEqual(await balances(), [3, 4, undefined]);
  const results = await Promise.all(
    Array.from({ length: 6 }, () =>
      transition(order.id, "shipping", "returned", {
        physicallyReceived: true,
      }),
    ),
  );
  assert.deepEqual(
    results.map((r) => r.status).sort(),
    [200, 409, 409, 409, 409, 409],
  );
  assert.deepEqual(await balances(), [5, 7, undefined]);
  assert.equal(
    (
      await transition(order.id, "returned", "returned", {
        physicallyReceived: true,
      })
    ).status,
    409,
  );
  const receipt = await fetch(origin + "/api/orders/" + order.code, {
    headers: { "X-Receipt-Secret": order.body.receiptSecret },
  });
  assert.equal((await receipt.json()).status, "returned");
});
test("Cancel and return cannot cross completed, shipping, or terminal sources", async () => {
  const order = await purchase();
  assert.equal(
    (
      await transition(order.id, "pending", "returned", {
        physicallyReceived: true,
      })
    ).status,
    409,
  );
  await ship(order.id);
  assert.equal(
    (await transition(order.id, "shipping", "cancelled")).status,
    409,
  );
  assert.equal(
    (await transition(order.id, "shipping", "completed")).status,
    200,
  );
  for (const expected of [
    "pending",
    "confirmed",
    "shipping",
    "completed",
    "returned",
    "cancelled",
  ]) {
    assert.equal(
      (await transition(order.id, expected, "cancelled")).status,
      409,
    );
    assert.equal(
      (
        await transition(order.id, expected, "returned", {
          physicallyReceived: true,
        })
      ).status,
      409,
    );
  }
  assert.deepEqual(await balances(), [3, 4, undefined]);
});
test("Concurrent cancel-vs-ship and received-return-vs-completed have one valid result", async () => {
  const order = await purchase();
  assert.equal(
    (await transition(order.id, "pending", "confirmed")).status,
    200,
  );
  const results = await Promise.all([
    transition(order.id, "confirmed", "cancelled"),
    transition(order.id, "confirmed", "shipping"),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const final = (await (await admin("/orders/" + order.id)).json()).status;
  assert.deepEqual(
    await balances(),
    final === "cancelled" ? [5, 7, undefined] : [3, 4, undefined],
  );
  const second = await purchase([line(stock)]);
  await ship(second.id);
  const last = await Promise.all([
    transition(second.id, "shipping", "returned", { physicallyReceived: true }),
    transition(second.id, "shipping", "completed"),
  ]);
  assert.deepEqual(last.map((r) => r.status).sort(), [200, 409]);
  const finalSecond = (await (await admin("/orders/" + second.id)).json())
    .status;
  const remaining =
    final === "cancelled" ? [5, 7, undefined] : [3, 4, undefined];
  if (finalSecond === "completed") remaining[0] = remaining[0]! - 1;
  assert.deepEqual(await balances(), remaining);
});
test("Concurrent cancellations of different orders add credits rather than overwrite balances", async () => {
  const first = await purchase([line(stock, 2), line(other, 2)]),
    second = await purchase([line(stock), line(other)]);
  assert.deepEqual(await balances(), [2, 4, undefined]);
  assert.deepEqual(
    (
      await Promise.all([
        transition(first.id, "pending", "cancelled"),
        transition(second.id, "pending", "cancelled"),
      ])
    ).map((r) => r.status),
    [200, 200],
  );
  assert.deepEqual(await balances(), [5, 7, undefined]);
});
test("Original stock tracking restores retained hidden/inactive pre-order inventory and never credits original pre-orders", async () => {
  const original = await purchase();
  assert.equal(
    (await admin("/products/" + productId, "PATCH", { status: "hidden" }))
      .status,
    200,
  );
  await editVariant(stock, {
    mode: "pre-order",
    stock: undefined,
    preparationEstimate: "4 ngày",
    active: false,
  });
  await editVariant(pre, { mode: "in-stock", preparationEstimate: undefined });
  assert.deepEqual(await balances(), [undefined, 4, 11]);
  assert.equal(
    (await transition(original.id, "pending", "cancelled")).status,
    200,
  );
  assert.deepEqual(await balances(), [undefined, 7, 11]);
  await editVariant(stock, {
    mode: "in-stock",
    preparationEstimate: undefined,
    active: true,
  });
  assert.deepEqual(await balances(), [5, 7, 11]);
  const detail = await (await admin("/orders/" + original.id)).json();
  assert.equal(detail.lines[0].mode, "in-stock");
  assert.equal(detail.lines[2].mode, "pre-order");
  assert.equal(detail.lines[2].preparationEstimate, "2–3 ngày");
});
test("New pre-order purchases do not consume or restore a retained balance", async () => {
  const original = await purchase([line(stock, 2)]);
  await db.collection("products").updateOne(
    { _id: productId },
    {
      $set: {
        "variants.0.mode": "pre-order",
        "variants.0.preparationEstimate": "4 ngày",
      },
    },
  );
  const newer = await purchase([line(stock, 4)]);
  assert.equal(
    (await transition(original.id, "pending", "cancelled")).status,
    200,
  );
  assert.equal(
    (await transition(newer.id, "pending", "cancelled")).status,
    200,
  );
  await db
    .collection("products")
    .updateOne({ _id: productId }, { $set: { status: "hidden" } });
  await editVariant(stock, {
    mode: "in-stock",
    preparationEstimate: undefined,
  });
  assert.deepEqual(await balances(), [5, 7, undefined]);
});
test("A missing second inventory identity rolls back first credit and order state; repair allows complete retry", async () => {
  const order = await purchase();
  await db
    .collection("products")
    .updateOne(
      { _id: productId },
      { $set: { "variants.1.id": "d".repeat(32) } },
    );
  const response = await transition(order.id, "pending", "cancelled");
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error.code, "ORDER_STOCK_CONFLICT");
  assert.equal(
    (await (await admin("/orders/" + order.id)).json()).status,
    "pending",
  );
  assert.deepEqual(await balances(), [3, 4, undefined]);
  await db
    .collection("products")
    .updateOne({ _id: productId }, { $set: { "variants.1.id": other } });
  assert.equal(
    (await transition(order.id, "pending", "cancelled")).status,
    200,
  );
  assert.deepEqual(await balances(), [5, 7, undefined]);
});
test("Restore bounds and invalid accounting reject the entire transition without clamping or partial credits", async () => {
  const order = await purchase();
  await db
    .collection("products")
    .updateOne({ _id: productId }, { $set: { status: "hidden" } });
  await editVariant(other, { stock: 1_000_000 });
  assert.equal(
    (await transition(order.id, "pending", "cancelled")).status,
    409,
  );
  assert.equal(
    (await (await admin("/orders/" + order.id)).json()).status,
    "pending",
  );
  assert.deepEqual(await balances(), [3, 1_000_000, undefined]);
  await editVariant(other, { stock: 4 });
  const stale = await product();
  assert.equal(
    (await transition(order.id, "pending", "cancelled")).status,
    200,
  );
  assert.deepEqual(await balances(), [5, 7, undefined]);
  assert.equal((await product()).revision, stale.revision + 2);
  assert.equal(
    (
      await admin("/products/" + productId + "/variants/" + stock, "PATCH", {
        revision: stale.revision,
        label: "250 g",
        price: 25000,
        active: true,
        mode: "in-stock",
        stock: 3,
      })
    ).status,
    409,
  );
});
test("Cancellation and return enforce authentication, CSRF, origin and strict writable keys", async () => {
  const order = await purchase();
  const path = "/orders/" + order.id + "/status";
  const command = { expectedStatus: "pending", status: "cancelled" };
  assert.equal(
    (await admin(path, "PATCH", command, { Cookie: "" })).status,
    401,
  );
  for (const extra of [
    { "X-CSRF-Token": "" },
    { Origin: "https://hostile.invalid" },
    { Origin: "null" },
    { Origin: "", Referer: "https://hostile.invalid" },
  ] as Record<string, string>[])
    assert.equal((await admin(path, "PATCH", command, extra)).status, 403);
  for (const extra of [
    { stockTrackedQuantity: 200 },
    { physicallyReceived: true },
    { statusOverride: "cancelled" },
    { $set: { status: "cancelled" } },
  ])
    assert.equal(
      (await admin(path, "PATCH", { ...command, ...extra })).status,
      400,
    );
  assert.deepEqual(await balances(), [3, 4, undefined]);
  assert.equal(
    (await (await admin("/orders/" + order.id)).json()).status,
    "pending",
  );
});

test("Invalid immutable accounting and unsafe inventory balances abort all credits", async () => {
  const order = await purchase();
  for (const bad of [-1, 1.5, Number.MAX_SAFE_INTEGER, "2", null]) {
    await db
      .collection("orders")
      .updateOne(
        { code: order.code },
        { $set: { "lines.1.stockTrackedQuantity": bad } },
      );
    assert.equal(
      (await transition(order.id, "pending", "cancelled")).status,
      409,
    );
    assert.equal(
      (await (await admin("/orders/" + order.id)).json()).status,
      "pending",
    );
    assert.deepEqual(await balances(), [3, 4, undefined]);
  }
  await db
    .collection("orders")
    .updateOne(
      { code: order.code },
      { $set: { "lines.1.stockTrackedQuantity": 3 } },
    );
  for (const bad of [-1, 1.5, Number.MAX_SAFE_INTEGER]) {
    await db
      .collection("products")
      .updateOne(
        { _id: productId },
        { $set: { "variants.1.inventoryBalance": bad } },
      );
    assert.equal(
      (await transition(order.id, "pending", "cancelled")).status,
      409,
    );
    assert.equal(
      (await (await admin("/orders/" + order.id)).json()).status,
      "pending",
    );
    assert.deepEqual(await balances(), [3, bad, undefined]);
  }
});
test("A storage failure after status CAS and an earlier stock credit rolls back the complete return", async () => {
  const order = await purchase();
  await ship(order.id);
  const index = "returns_failure_fixture";
  await db
    .collection("products")
    .createIndex(
      { "variants.inventoryBalance": 1 },
      { unique: true, name: index },
    );
  try {
    // Restoring the second variant to7 conflicts with another Product; the first credit must roll back.
    await db
      .collection("products")
      .insertOne({ _id: new ObjectId(), variants: [{ inventoryBalance: 7 }] });
    assert.equal(
      (
        await transition(order.id, "shipping", "returned", {
          physicallyReceived: true,
        })
      ).status,
      500,
    );
    assert.equal(
      (await (await admin("/orders/" + order.id)).json()).status,
      "shipping",
    );
    assert.deepEqual(await balances(), [3, 4, undefined]);
  } finally {
    await db.collection("products").dropIndex(index);
  }
  assert.equal(
    (
      await transition(order.id, "shipping", "returned", {
        physicallyReceived: true,
      })
    ).status,
    200,
  );
  assert.deepEqual(await balances(), [5, 7, undefined]);
});
