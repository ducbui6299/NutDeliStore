import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { createServer, type Server } from "node:http";
import { randomBytes } from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";
import { hash, argon2id } from "argon2";
import { createApp } from "../../apps/api/src/app.js";
const databaseName = process.env.MONGODB_DB!;
assert.match(databaseName, /^nutdeli_test(?:_|$)/);
const client = new MongoClient(process.env.MONGODB_URI!);
const db = client.db(databaseName);
let server: Server, origin: string, cookie: string, csrf: string;
before(async () => {
  await client.connect();
  await db.collection("admins").deleteMany({});
  await db.collection("admins").insertOne({
    username: "orders-owner",
    passwordHash: await hash("orders-test-password", { type: argon2id }),
    authVersion: 1,
  });
  server = createServer(createApp(db, { webOrigin: process.env.WEB_ORIGIN! }));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  origin = "http://127.0.0.1:" + address.port;
});
beforeEach(async () => {
  await db.collection("orders").deleteMany({});
  await db.collection("adminLoginAttempts").deleteMany({});
  const response = await fetch(origin + "/api/admin/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: process.env.WEB_ORIGIN!,
      "X-CSRF-Token": "login",
    },
    body: JSON.stringify({
      username: "orders-owner",
      password: "orders-test-password",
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
async function fixtures(count: number) {
  const at = new Date("2026-01-01T00:00:00Z");
  const orders = Array.from({ length: count }, (_, i) => ({
    _id: new ObjectId(),
    code: "ND-" + String(i).padStart(24, "0"),
    status: "pending",
    paymentMethod: "COD",
    recipient: {
      name: "Người nhận " + i,
      phone: "0901234567",
      address: "Địa chỉ riêng tư kiểm thử",
      note: "Gọi trước",
    },
    lines: [],
    shopName: "Hạt lành",
    subtotal: 25000,
    shippingFee: 30000,
    grandTotal: 55000,
    deliveryTogether: false,
    attemptKey: randomBytes(32).toString("hex"),
    requestDigest: "a".repeat(64),
    receiptSecretHash: "b".repeat(64),
    createdAt: at,
    updatedAt: at,
  }));
  if (count) await db.collection("orders").insertMany(orders);
  return orders.reverse();
}
test("Admin reads a bounded positive summary projection with stable order and accurate metadata", async () => {
  const fixture = await fixtures(135);
  const response = await request("/orders");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const page = await response.json();
  assert.deepEqual(
    [page.page, page.limit, page.total, page.totalPages, page.items.length],
    [1, 50, 135, 3, 50],
  );
  assert.deepEqual(
    Object.keys(page.items[0]).sort(),
    ["id", "code", "createdAt", "recipientName", "grandTotal", "status"].sort(),
  );
  assert.deepEqual(
    page.items.map((o: { id: string }) => o.id),
    fixture.slice(0, 50).map((o) => o._id.toHexString()),
  );
});

test("Admin reads checkout snapshots and completes COD only through atomic forward transitions", async () => {
  await db.collection("products").deleteMany({});
  await db.collection("categories").deleteMany({});
  const category = await (
    await request("/categories", "POST", { name: "Hạt" })
  ).json();
  let product = await (
    await request("/products", "POST", {
      name: "Hạnh nhân gốc",
      description: "Hạt sạch",
      categoryId: category.id,
    })
  ).json();
  product = await (
    await request(`/products/${product.id}/variants`, "POST", {
      revision: product.revision,
      label: "250 g",
      price: 25000,
      active: true,
      mode: "pre-order",
      preparationEstimate: "2–3 ngày",
    })
  ).json();
  // Gallery itself is covered by gallery HTTP tests; this fixture permits publication for this order tracer.
  await db.collection("products").updateOne(
    { _id: new ObjectId(product.id) },
    {
      $set: {
        gallery: [
          { id: "d".repeat(32), filename: "test.webp", width: 1, height: 1 },
        ],
        thumbnailId: "d".repeat(32),
      },
    },
  );
  assert.equal(
    (
      await request(`/products/${product.id}/publish`, "POST", {
        revision: product.revision,
      })
    ).status,
    200,
  );
  await db
    .collection<{ _id: string; [key: string]: unknown }>("settings")
    .replaceOne(
      { _id: "shop" },
      { _id: "shop", shopName: "Hạt lành", shippingFee: 30000 },
      { upsert: true },
    );
  const lines = [
    { productId: product.id, variantId: product.variants[0].id, quantity: 2 },
  ];
  const quote = await (
    await fetch(origin + "/api/cart/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lines }),
    })
  ).json();
  const purchase = {
    lines,
    recipient: {
      name: "Nguyễn An",
      phone: "0901234567",
      address: "12 Đường Mai, phường Bến Thành, TP Hồ Chí Minh",
      note: "Gọi trước",
    },
    acceptedFingerprint: quote.fingerprint,
    attemptKey: randomBytes(32).toString("hex"),
    receiptSecret: randomBytes(32).toString("hex"),
  };
  const created = await fetch(origin + "/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(purchase),
  });
  assert.equal(created.status, 201);
  const code = (await created.json()).code;
  const summary = (await (await request("/orders")).json()).items[0];
  assert.equal(summary.code, code);
  const path = "/orders/" + summary.id;
  const first = await request(path);
  assert.equal(first.status, 200);
  const snapshot = await first.json();
  assert.equal(snapshot.lines[0].preparationEstimate, "2–3 ngày");
  assert.equal(snapshot.grandTotal, 80000);
  for (const key of [
    "attemptKey",
    "requestDigest",
    "receiptSecretHash",
    "stockTrackedQuantity",
    "inventoryBalance",
  ])
    assert.equal(JSON.stringify(snapshot).includes('"' + key + '"'), false);
  const latest = await (await request(`/products/${product.id}`)).json();
  assert.equal(
    (
      await request(
        `/products/${product.id}/variants/${product.variants[0].id}`,
        "PATCH",
        {
          revision: latest.revision,
          label: "Quy cách mới",
          price: 1,
          active: true,
          mode: "in-stock",
          stock: 9,
        },
      )
    ).status,
    200,
  );
  await request(`/products/${product.id}`, "PATCH", {
    name: "Tên mới",
    status: "hidden",
  });
  assert.deepEqual(await (await request(path)).json(), snapshot);
  assert.equal(
    (
      await request(path + "/status", "PATCH", {
        expectedStatus: "pending",
        status: "shipping",
      })
    ).status,
    409,
  );
  const confirmed = await request(path + "/status", "PATCH", {
    expectedStatus: "pending",
    status: "confirmed",
  });
  assert.equal(confirmed.status, 200);
  assert.equal((await confirmed.json()).status, "confirmed");
  assert.equal(
    (
      await request(path + "/status", "PATCH", {
        expectedStatus: "pending",
        status: "confirmed",
      })
    ).status,
    409,
  );
  const concurrent = await Promise.all(
    Array.from({ length: 4 }, () =>
      request(path + "/status", "PATCH", {
        expectedStatus: "confirmed",
        status: "shipping",
      }),
    ),
  );
  assert.deepEqual(
    concurrent.map((r) => r.status).sort(),
    [200, 409, 409, 409],
  );
  const completed = await request(path + "/status", "PATCH", {
    expectedStatus: "shipping",
    status: "completed",
  });
  assert.equal(completed.status, 200);
  assert.equal((await completed.json()).status, "completed");
  for (const status of [
    "pending",
    "confirmed",
    "shipping",
    "completed",
    "cancelled",
    "returned",
  ])
    assert.ok(
      [400, 409].includes(
        (
          await request(path + "/status", "PATCH", {
            expectedStatus: "shipping",
            status,
          })
        ).status,
      ),
    );
  const receipt = await fetch(origin + "/api/orders/" + code, {
    headers: { "X-Receipt-Secret": purchase.receiptSecret },
  });
  const finalReceipt = await receipt.json();
  assert.equal(finalReceipt.status, "completed");
  assert.equal(finalReceipt.lines[0].productName, "Hạnh nhân gốc");
  assert.equal(finalReceipt.lines[0].variantLabel, "250 g");
  assert.deepEqual(finalReceipt.recipient, purchase.recipient);
  assert.equal(
    (await (await request(`/products/${product.id}`)).json()).variants[0].stock,
    9,
  );
});
test("Order pages support cap, short, zero, beyond end and reject ambiguous or unsafe input", async () => {
  await fixtures(135);
  for (const [query, length, totalPages] of [
    ["?limit=100", 100, 2],
    ["?page=3&limit=50", 35, 3],
    ["?page=4&limit=50", 0, 3],
  ] as const) {
    const response = await request("/orders" + query);
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.items.length, length);
    assert.equal(result.total, 135);
    assert.equal(result.totalPages, totalPages);
  }
  await db.collection("orders").deleteMany({});
  await fixtures(10);
  const ten = await (await request("/orders?limit=20")).json();
  assert.deepEqual([ten.items.length, ten.total, ten.totalPages], [10, 10, 1]);
  await db.collection("orders").deleteMany({});
  const empty = await (await request("/orders?limit=20")).json();
  assert.deepEqual(
    [empty.items.length, empty.total, empty.totalPages],
    [0, 0, 0],
  );
  for (const query of [
    "limit=0",
    "limit=-1",
    "limit=1.5",
    "limit=101",
    "limit=no",
    "limit=",
    "limit=20&limit=50",
    "limit[]=20",
    "limit[$gt]=0",
    "page=0",
    "page=-1",
    "page=1.1",
    "page=no",
    "page=1&page=2",
    "page=999999999999999999999",
    "page=1000002",
    "q=private",
  ])
    assert.equal((await request("/orders?" + query)).status, 400, query);
});
test("Every order endpoint authorizes, mutations require CSRF/origin and writable keys are strict", async () => {
  const [order] = await fixtures(1);
  const path = "/orders/" + order!._id.toHexString();
  for (const target of [
    "/orders",
    "/orders?limit=100",
    path,
    path + "/status",
  ]) {
    const response = await request(
      target,
      target.endsWith("status") ? "PATCH" : "GET",
      target.endsWith("status")
        ? { expectedStatus: "pending", status: "confirmed" }
        : undefined,
      { Cookie: "" },
    );
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(
      JSON.stringify(await response.json()).includes(order!.recipient.name),
      false,
    );
  }
  const command = { expectedStatus: "pending", status: "confirmed" };
  for (const extra of [
    { "X-CSRF-Token": "" },
    { "X-CSRF-Token": "a".repeat(64) },
    { Origin: "https://hostile.invalid" },
    { Origin: "null" },
    { Origin: "", Referer: "https://hostile.invalid" },
  ] as Record<string, string>[])
    assert.equal(
      (await request(path + "/status", "PATCH", command, extra)).status,
      403,
    );
  for (const body of [
    { ...command, grandTotal: 1 },
    { ...command, recipient: { name: "X" } },
    { ...command, attemptKey: "x" },
    { status: "confirmed" },
    { ...command, $set: { status: "completed" } },
    [],
    null,
  ])
    assert.equal((await request(path + "/status", "PATCH", body)).status, 400);
  for (const invalid of ["invalid", "a".repeat(32), "%E0%A4%A", "%00"]) {
    assert.equal((await request("/orders/" + invalid)).status, 400);
    assert.equal(
      (await request("/orders/" + invalid + "/status", "PATCH", command))
        .status,
      400,
    );
  }
  assert.equal((await request("/orders/" + new ObjectId())).status, 404);
  assert.equal((await request(path)).status, 200);
  assert.equal((await (await request(path)).json()).status, "pending");
  assert.equal((await request(path + "/status", "PATCH", command)).status, 200);
});
