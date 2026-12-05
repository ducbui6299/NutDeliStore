import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { createServer, type Server } from "node:http";
import { randomBytes } from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";
import { createApp } from "../../apps/api/src/app.js";
const name = process.env.MONGODB_DB!;
assert.match(name, /^nutdeli_test(?:_|$)/);
const client = new MongoClient(process.env.MONGODB_URI!);
const database = client.db(name);
const id = new ObjectId(),
  stock = "a".repeat(32),
  other = "b".repeat(32),
  pre = "c".repeat(32);
let server: Server, origin: string;
before(async () => {
  await client.connect();
  server = createServer(
    createApp(database, { webOrigin: process.env.WEB_ORIGIN! }),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  origin = "http://127.0.0.1:" + address.port;
});
beforeEach(async () => {
  await database.collection("orders").deleteMany({});
  await database.collection("products").deleteMany({});
  await database.collection("products").insertOne({
    _id: id,
    name: "Hạnh nhân",
    status: "published",
    revision: 0,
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
        inventoryBalance: 5,
      },
      {
        id: pre,
        label: "500 g",
        price: 40000,
        active: true,
        mode: "pre-order",
        inventoryBalance: 777,
        preparationEstimate: "2–3 ngày",
      },
    ],
  });
  await database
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
const selection = (variantId = stock, quantity = 1) => ({
  productId: id.toHexString(),
  variantId,
  quantity,
});
async function post(path: string, body: unknown) {
  return fetch(origin + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
async function attempt(lines = [selection()]) {
  const response = await post("/api/cart/quote", { lines });
  assert.equal(response.status, 200);
  const quote = await response.json();
  return {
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
}
async function receipt(code: string, secret?: string) {
  return fetch(origin + "/api/orders/" + code, {
    headers: secret ? { "X-Receipt-Secret": secret } : {},
  });
}
test("Guest creates COD order and privately reads persisted authoritative snapshots", async () => {
  const body = await attempt([
    selection(stock, 2),
    selection(other),
    selection(pre),
  ]);
  const response = await post("/api/orders", body);
  assert.equal(response.status, 201);
  const { code } = await response.json();
  const read = await receipt(code, body.receiptSecret);
  assert.equal(read.status, 200);
  assert.equal(read.headers.get("cache-control"), "no-store");
  assert.equal(read.headers.get("referrer-policy"), "no-referrer");
  const order = await read.json();
  assert.equal(order.status, "pending");
  assert.equal(order.paymentMethod, "COD");
  assert.equal(order.shopName, "Hạt lành");
  assert.equal(order.subtotal, 160000);
  assert.equal(order.grandTotal, 190000);
  assert.equal(order.shippingFee, 30000);
  assert.equal(order.deliveryTogether, true);
  assert.equal(order.lines[2].preparationEstimate, "2–3 ngày");
  assert.equal(order.recipient.name, "Nguyễn An");
  assert.equal(
    order.lines.every(
      (line: Record<string, unknown>) =>
        !["stockTrackedQuantity", "inventoryBalance", "stock"].some(
          (key) => key in line,
        ),
    ),
    true,
  );
  for (const forbidden of [
    "attemptKey",
    "receiptSecret",
    "requestDigest",
    "receiptSecretHash",
    "inventoryBalance",
    "_id",
  ])
    assert.equal(forbidden in order, false);
  assert.equal(
    (
      await post("/api/cart/quote", {
        lines: [selection(stock, 3), selection(other, 4)],
      })
    ).status,
    200,
  );
  assert.equal(
    (await post("/api/cart/quote", { lines: [selection(stock, 4)] })).status,
    409,
  );
});

test("In-stock and pre-order carts each pay one fee, and pre-order never consumes retained inventory", async () => {
  for (const variant of [stock, pre]) {
    const body = await attempt([
      selection(variant, variant === pre ? 1000 : 2),
    ]);
    const response = await post("/api/orders", body);
    assert.equal(response.status, 201);
    const order = await (
      await receipt((await response.json()).code, body.receiptSecret)
    ).json();
    assert.equal(order.deliveryTogether, false);
    assert.equal(order.shippingFee, 30000);
    assert.equal(order.lines[0].quantity, variant === pre ? 1000 : 2);
  }
  await database
    .collection("products")
    .updateOne({ _id: id }, { $set: { "variants.2.mode": "in-stock" } });
  assert.equal(
    (await post("/api/cart/quote", { lines: [selection(pre, 777)] })).status,
    200,
  );
  assert.equal(
    (await post("/api/cart/quote", { lines: [selection(pre, 778)] })).status,
    409,
  );
});

test("Changed price and fee require explicit acceptance even when total is unchanged; preparation and mode also matter", async () => {
  const body = await attempt();
  await database
    .collection("products")
    .updateOne({ _id: id }, { $set: { "variants.0.price": 30000 } });
  await database
    .collection<{ _id: string; shippingFee: number }>("settings")
    .updateOne({ _id: "shop" }, { $set: { shippingFee: 25000 } });
  const changed = await post("/api/orders", body);
  assert.equal(changed.status, 409);
  const data = await changed.json();
  assert.equal(data.error.code, "QUOTE_CHANGED");
  assert.equal(data.quote.grandTotal, 55000);
  assert.equal(data.quote.lines[0].unitPrice, 30000);
  assert.equal(data.quote.shippingFee, 25000);
  assert.equal(
    (await post("/api/cart/quote", { lines: [selection(stock, 5)] })).status,
    200,
  );
  assert.equal(
    (
      await post("/api/orders", {
        ...body,
        acceptedFingerprint: data.quote.fingerprint,
      })
    ).status,
    201,
  );
  const preparing = await attempt([selection(pre)]);
  await database
    .collection("products")
    .updateOne(
      { _id: id },
      { $set: { "variants.2.preparationEstimate": "7 ngày" } },
    );
  assert.equal((await post("/api/orders", preparing)).status, 409);
  const mode = await attempt();
  await database.collection("products").updateOne(
    { _id: id },
    {
      $set: {
        "variants.0.mode": "pre-order",
        "variants.0.preparationEstimate": "1 ngày",
      },
    },
  );
  assert.equal((await post("/api/orders", mode)).status, 409);
});

test("Concurrent retries create one purchase, deduct once, and original request still works after catalog and fee changes", async () => {
  const body = await attempt([selection(stock, 5), selection(pre)]);
  const responses = await Promise.all(
    Array.from({ length: 8 }, () => post("/api/orders", body)),
  );
  assert.equal(
    responses.filter((response) => response.status === 201).length,
    1,
  );
  assert.equal(
    responses.every((response) => [200, 201].includes(response.status)),
    true,
  );
  const results = await Promise.all(
    responses.map((response) => response.json()),
  );
  assert.equal(new Set(results.map((result) => result.code)).size, 1);
  const code = results[0].code;
  const reordered = await post("/api/orders", {
    ...body,
    lines: [...body.lines].reverse(),
  });
  assert.equal(reordered.status, 200);
  assert.equal((await reordered.json()).code, code);
  const original = await (await receipt(code, body.receiptSecret)).json();
  await database.collection("products").updateOne(
    { _id: id },
    {
      $set: {
        status: "hidden",
        name: "Đổi tên",
        "variants.0.price": 99000,
        "variants.2.label": "Nhãn khác",
        "variants.2.preparationEstimate": "10 ngày",
      },
    },
  );
  await database
    .collection<{ _id: string; shippingFee: number; shopName: string }>(
      "settings",
    )
    .updateOne(
      { _id: "shop" },
      { $set: { shippingFee: 99999, shopName: "Tên mới" } },
    );
  const retry = await post("/api/orders", body);
  assert.equal(retry.status, 200);
  assert.equal((await retry.json()).code, code);
  assert.deepEqual(
    await (await receipt(code, body.receiptSecret)).json(),
    original,
  );
});

test("Two last-unit buyers produce one order and the loser cannot consume stock", async () => {
  const buyers = [
    await attempt([selection(stock, 5)]),
    await attempt([selection(stock, 5)]),
  ];
  const responses = await Promise.all(
    buyers.map((body) => post("/api/orders", body)),
  );
  assert.deepEqual(
    responses.map((response) => response.status).sort(),
    [201, 409],
  );
  for (let index = 0; index < buyers.length; index++) {
    const response = await post("/api/orders", buyers[index]);
    assert.equal(response.status, responses[index].status === 201 ? 200 : 409);
  }
  assert.equal(
    (await post("/api/cart/quote", { lines: [selection()] })).status,
    409,
  );
});

test("Overlapping mixed carts roll back the losing buyer's private first-line deduction", async () => {
  const sharedId = new ObjectId("ffffffffffffffffffffffff"),
    sharedVariant = "f".repeat(32);
  await database.collection("products").insertOne({
    _id: sharedId,
    name: "Hạt cuối",
    status: "published",
    revision: 0,
    variants: [
      {
        id: sharedVariant,
        label: "Gói",
        price: 10000,
        active: true,
        mode: "in-stock",
        inventoryBalance: 1,
      },
    ],
  });
  const shared = {
    productId: sharedId.toHexString(),
    variantId: sharedVariant,
    quantity: 1,
  };
  const buyers = [
    await attempt([selection(stock, 5), selection(pre), shared]),
    await attempt([selection(other, 5), selection(pre), shared]),
  ];
  const results = await Promise.all(
    buyers.map((body) => post("/api/orders", body)),
  );
  assert.deepEqual(
    results.map((response) => response.status).sort(),
    [201, 409],
  );
  const loserVariant = results[0].status === 409 ? stock : other;
  assert.equal(
    (await post("/api/cart/quote", { lines: [selection(loserVariant, 5)] }))
      .status,
    200,
  );
  const rescued = await attempt([selection(loserVariant, 5), selection(pre)]);
  assert.equal((await post("/api/orders", rescued)).status, 201);
});

test("Persistence failure after eligible deductions rolls back the full purchase and permits safe retry", async () => {
  const first = await attempt([selection(pre)]);
  assert.equal((await post("/api/orders", first)).status, 201);
  // A suite-only uniqueness constraint deterministically rejects the next insert after its stock writes.
  await database
    .collection("orders")
    .createIndex(
      { paymentMethod: 1 },
      { unique: true, name: "test_persistence_failure" },
    );
  const body = await attempt([selection(stock, 5), selection(other, 5)]);
  try {
    assert.equal((await post("/api/orders", body)).status, 500);
    assert.equal(
      (await post("/api/cart/quote", { lines: body.lines })).status,
      200,
    );
  } finally {
    await database.collection("orders").dropIndex("test_persistence_failure");
  }
  assert.equal((await post("/api/orders", body)).status, 201);
  assert.equal((await post("/api/orders", body)).status, 200);
});

test("Wrong receipt or reused-attempt body reveals no recipient data or order code and grants no admin access", async () => {
  const body = await attempt();
  const response = await post("/api/orders", body);
  const { code } = await response.json();
  const secret = randomBytes(32).toString("hex");
  for (const value of [undefined, secret, body.attemptKey]) {
    const denied = await receipt(code, value);
    assert.equal(denied.status, 404);
    const data = await denied.json();
    assert.deepEqual(Object.keys(data), ["error"]);
  }
  assert.equal(
    (await receipt(id.toHexString(), body.receiptSecret)).status,
    404,
  );
  for (const changed of [
    { ...body, receiptSecret: secret },
    { ...body, recipient: { ...body.recipient, name: "Người khác" } },
    { ...body, lines: [selection(stock, 2)] },
    { ...body, acceptedFingerprint: "0".repeat(64) },
  ]) {
    const denied = await post("/api/orders", changed);
    assert.equal(denied.status, 409);
    const data = await denied.json();
    assert.deepEqual(Object.keys(data), ["error"]);
    assert.equal(data.error.code, "ATTEMPT_CONFLICT");
  }
  assert.equal(
    (
      await fetch(origin + "/api/admin/orders", {
        headers: { "X-Receipt-Secret": body.receiptSecret },
      })
    ).status,
    401,
  );
  const preflight = await fetch(origin + "/api/orders/" + code, {
    method: "OPTIONS",
    headers: {
      Origin: process.env.WEB_ORIGIN!,
      "Access-Control-Request-Method": "GET",
      "Access-Control-Request-Headers": "x-receipt-secret",
    },
  });
  assert.match(
    preflight.headers.get("access-control-allow-headers")!,
    /X-Receipt-Secret/i,
  );
});

test("Checkout rejects malformed customer input, forged totals/internal fields and unavailable selections", async () => {
  const body = await attempt();
  const malformed: unknown[] = [
    null,
    {},
    { ...body, status: "completed" },
    { ...body, grandTotal: 1 },
    { ...body, lines: [{ ...selection(), price: 1 }] },
    { ...body, lines: [selection(), selection()] },
    { ...body, lines: [selection(stock, 0)] },
    { ...body, lines: [selection(stock, 1001)] },
    { ...body, attemptKey: "short" },
    { ...body, receiptSecret: body.receiptSecret.toUpperCase() },
  ];
  for (const recipient of [
    { ...body.recipient, name: " " },
    { ...body.recipient, name: "N\nA" },
    { ...body.recipient, phone: "123" },
    { ...body.recipient, address: "12" },
    { ...body.recipient, note: "a".repeat(1001) },
    { ...body.recipient, role: "admin" },
  ])
    malformed.push({ ...body, recipient });
  for (const input of malformed)
    assert.equal((await post("/api/orders", input)).status, 400);
  await database
    .collection("products")
    .updateOne({ _id: id }, { $set: { "variants.0.active": false } });
  assert.equal((await post("/api/orders", body)).status, 409);
  assert.equal(
    (await post("/api/cart/quote", { lines: [selection(other, 5)] })).status,
    200,
  );
});

test("An admin-created published product can be bought; its stale variant form cannot restore sold units", async () => {
  const { hash, argon2id } = await import("argon2");
  await database
    .collection<{ _id: string; [key: string]: unknown }>("admins")
    .replaceOne(
      { _id: "owner" },
      {
        _id: "owner",
        username: "checkout-owner",
        passwordHash: await hash("checkout-test-password", { type: argon2id }),
        authVersion: 1,
      },
      { upsert: true },
    );
  await database.collection("adminLoginAttempts").deleteMany({});
  const login = await fetch(origin + "/api/admin/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: process.env.WEB_ORIGIN!,
      "X-CSRF-Token": "login",
    },
    body: JSON.stringify({
      username: "checkout-owner",
      password: "checkout-test-password",
    }),
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie")!.split(";")[0]!;
  const csrf = (await login.json()).csrfToken;
  const headers = {
    Cookie: cookie,
    Origin: process.env.WEB_ORIGIN!,
    "X-CSRF-Token": csrf,
    "Content-Type": "application/json",
  };
  const admin = (path: string, method = "GET", body?: unknown) =>
    fetch(origin + "/api/admin" + path, {
      method,
      headers,
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  const category = await (
    await admin("/categories", "POST", { name: "Hạt bán thật" })
  ).json();
  let product = await (
    await admin("/products", "POST", {
      name: "Hạnh nhân từ quản trị",
      description: "Hạt nguyên chất",
      categoryId: category.id,
    })
  ).json();
  const path = "/products/" + product.id;
  for (const label of ["Túi 250 g", "Hũ 500 g"])
    product = await (
      await admin(path + "/variants", "POST", {
        revision: product.revision,
        label,
        price: 25000,
        active: true,
        mode: "in-stock",
        stock: 5,
      })
    ).json();
  const sharp = (await import("sharp")).default;
  const image = await sharp({
    create: { width: 20, height: 20, channels: 3, background: "green" },
  })
    .png()
    .toBuffer();
  const form = new FormData();
  form.set("revision", String(product.revision));
  form.append(
    "images",
    new Blob([new Uint8Array(image)], { type: "image/png" }),
    "nuts.png",
  );
  const uploaded = await fetch(origin + "/api/admin" + path + "/gallery", {
    method: "POST",
    headers: {
      Cookie: cookie,
      Origin: process.env.WEB_ORIGIN!,
      "X-CSRF-Token": csrf,
    },
    body: form,
  });
  assert.equal(uploaded.status, 201);
  product = await uploaded.json();
  const published = await admin(path + "/publish", "POST", {
    revision: product.revision,
  });
  assert.equal(published.status, 200);
  const stale = await published.json();
  const lines = stale.variants.map(
    (variant: { id: string }, index: number) => ({
      productId: product.id,
      variantId: variant.id,
      quantity: index === 0 ? 2 : 1,
    }),
  );
  const quote = await post("/api/cart/quote", { lines });
  assert.equal(quote.status, 200);
  const body = {
    ...(await attempt()),
    lines,
    acceptedFingerprint: (await quote.json()).fingerprint,
  };
  assert.equal((await post("/api/orders", body)).status, 201);
  const update = await admin(
    path + "/variants/" + stale.variants[0].id,
    "PATCH",
    {
      revision: stale.revision,
      label: "Túi 250 g",
      price: 25000,
      active: true,
      mode: "in-stock",
      stock: 5,
    },
  );
  assert.equal(update.status, 409);
  const current = await (await admin(path)).json();
  assert.equal(current.revision, stale.revision + 2);
  assert.equal(current.variants[0].stock, 3);
  assert.equal(current.variants[1].stock, 4);
});

test("Malformed percent-encoded receipt codes return a safe client error", async () => {
  const response = await fetch(origin + "/api/orders/%E0%A4%A", {
    headers: { "X-Receipt-Secret": "a".repeat(64) },
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    error: { code: "INVALID_ORDER", message: "Mã xác nhận không hợp lệ." },
  });
  assert.equal(response.headers.get("cache-control"), "no-store");
});
