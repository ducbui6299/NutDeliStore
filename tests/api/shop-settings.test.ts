import assert from "node:assert/strict";
import { after, before, test } from "node:test";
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
async function start() {
  server = createServer(
    createApp(client.db(databaseName), { webOrigin: process.env.WEB_ORIGIN! }),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  origin = "http://127.0.0.1:" + address.port;
}
before(async () => {
  await client.connect();
  const db = client.db(databaseName);
  await db.collection("settings").deleteMany({});
  await db.collection("adminLoginAttempts").deleteMany({});
  await db
    .collection<{ _id: string; [key: string]: unknown }>("admins")
    .replaceOne(
      { _id: "owner" },
      {
        username: "settings-owner",
        passwordHash: await hash("settings-test-password", { type: argon2id }),
        authVersion: 1,
      },
      { upsert: true },
    );
  await start();
  const response = await fetch(origin + "/api/admin/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: process.env.WEB_ORIGIN!,
      "X-CSRF-Token": "login",
    },
    body: JSON.stringify({
      username: "settings-owner",
      password: "settings-test-password",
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
  method = "GET",
  body?: unknown,
  headers: Record<string, string> = {},
) {
  return fetch(origin + "/api/admin/settings", {
    method,
    headers: {
      Cookie: cookie,
      Origin: process.env.WEB_ORIGIN!,
      "X-CSRF-Token": csrf,
      "Content-Type": "application/json",
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
test("Public and admin GET requests do not create missing settings", async () => {
  assert.equal((await fetch(origin + "/api/settings")).status, 503);
  assert.equal((await request()).status, 503);
  assert.equal((await uploadLogo(Buffer.from("not an image"))).status, 400);
  assert.equal((await fetch(origin + "/api/settings")).status, 503);
});
test("Admin saves configured name and integer VND fee including free shipping; public data and restart preserve settings", async () => {
  assert.equal((await request("PATCH", { shippingFee: 30000 })).status, 200);
  const initial = await request();
  assert.equal(initial.status, 200);
  assert.deepEqual(await initial.json(), {
    shopName: "NutDeli",
    logoUrl: null,
    shippingFee: 30000,
  });
  const saved = await request("PATCH", {
    shopName: "  Hạt lành <script>  ",
    shippingFee: 0,
  });
  assert.equal(saved.status, 200);
  assert.deepEqual(await saved.json(), {
    shopName: "Hạt lành <script>",
    logoUrl: null,
    shippingFee: 0,
  });
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await start();
  assert.deepEqual(await (await request()).json(), {
    shopName: "Hạt lành <script>",
    logoUrl: null,
    shippingFee: 0,
  });
  assert.deepEqual(await (await fetch(origin + "/api/settings")).json(), {
    shopName: "Hạt lành <script>",
    logoUrl: null,
    shippingFee: 0,
  });
});
test("Shop names reject C1 controls without changing public branding and preserve Vietnamese text", async () => {
  const name = "Hạt lành Việt Nam";
  assert.equal((await request("PATCH", { shopName: name })).status, 200);
  for (const control of ["\u0085", "\u009f"]) {
    const rejected = await request("PATCH", {
      shopName: "Hạt" + control + "lành",
    });
    assert.equal(rejected.status, 400);
    assert.equal(
      (await (await fetch(origin + "/api/settings")).json()).shopName,
      name,
    );
  }
});

test("Settings reject invalid fees, names, internal fields and unauthorized mutations", async () => {
  for (const body of [
    {},
    { shippingFee: -1 },
    { shippingFee: 1.5 },
    { shippingFee: "30000" },
    { shippingFee: 1000000001 },
    { shippingFee: null },
    { shopName: " " },
    { shopName: "a".repeat(101) },
    { shopName: "bad\nname" },
    { logoUrl: "/api/admin/products/any" },
    { $set: { shippingFee: 0 } },
  ]) {
    assert.equal((await request("PATCH", body)).status, 400);
  }
  assert.equal((await fetch(origin + "/api/admin/settings")).status, 401);
  assert.equal(
    (await request("PATCH", { shippingFee: 1 }, { "X-CSRF-Token": "" })).status,
    403,
  );
  assert.equal(
    (
      await request(
        "PATCH",
        { shippingFee: 1 },
        { Origin: "https://hostile.example" },
      )
    ).status,
    403,
  );
  assert.equal((await request()).headers.get("cache-control"), "no-store");
});

const png = await (
  await import("sharp")
)
  .default({
    create: { width: 32, height: 24, channels: 3, background: "green" },
  })
  .png()
  .toBuffer();
async function uploadLogo(
  bytes = png,
  mediaType = "image/png",
  extra: Record<string, string> = {},
) {
  const form = new FormData();
  form.append(
    "logo",
    new Blob([new Uint8Array(bytes)], { type: mediaType }),
    "../../product.png",
  );
  return fetch(origin + "/api/admin/settings/logo", {
    method: "POST",
    headers: {
      Cookie: cookie,
      Origin: process.env.WEB_ORIGIN!,
      "X-CSRF-Token": csrf,
      ...extra,
    },
    body: form,
  });
}
async function api(path: string, method = "GET", body?: unknown) {
  return fetch(origin + "/api/admin" + path, {
    method,
    headers: {
      Cookie: cookie,
      Origin: process.env.WEB_ORIGIN!,
      "X-CSRF-Token": csrf,
      "Content-Type": "application/json",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
test("Safe settings-owned logos replace atomically, preserve product media and survive restart with concurrent settings writes", async () => {
  const category = await (
    await api("/categories", "POST", { name: "Logo test" })
  ).json();
  const product = await (
    await api("/products", "POST", {
      name: "Hạnh nhân",
      description: "Hạt",
      categoryId: category.id,
    })
  ).json();
  const productForm = new FormData();
  productForm.append("revision", "0");
  productForm.append(
    "images",
    new Blob([new Uint8Array(png)], { type: "image/png" }),
    "product.png",
  );
  const productResponse = await fetch(
    origin + "/api/admin/products/" + product.id + "/gallery",
    {
      method: "POST",
      headers: {
        Cookie: cookie,
        Origin: process.env.WEB_ORIGIN!,
        "X-CSRF-Token": csrf,
      },
      body: productForm,
    },
  );
  assert.equal(productResponse.status, 201);
  const productImage = (await productResponse.json()).gallery[0].url;
  const first = await uploadLogo();
  assert.equal(first.status, 200);
  const oldUrl = (await first.json()).logoUrl;
  assert.match(oldUrl, /^\/api\/settings\/logo\/[a-f0-9]{32}$/);
  const image = await fetch(origin + oldUrl);
  assert.equal(image.status, 200);
  assert.match(image.headers.get("content-type")!, /image\/webp/);
  const uploads = await Promise.all([
    uploadLogo(),
    uploadLogo(),
    request("PATCH", { shopName: "Logo đồng thời" }),
    request("PATCH", { shippingFee: 12345 }),
  ]);
  for (const response of uploads) assert.equal(response.status, 200);
  const current = await (await request()).json();
  assert.equal(current.shopName, "Logo đồng thời");
  assert.equal(current.shippingFee, 12345);
  assert.notEqual(current.logoUrl, oldUrl);
  assert.equal((await fetch(origin + oldUrl)).status, 404);
  for (const response of uploads.slice(0, 2)) {
    const saved = await response.json();
    if (saved.logoUrl !== current.logoUrl)
      assert.equal((await fetch(origin + saved.logoUrl)).status, 404);
  }
  assert.equal(
    (await fetch(origin + productImage, { headers: { Cookie: cookie } }))
      .status,
    200,
  );
  assert.equal(
    (
      await fetch(
        origin + "/api/settings/logo/" + productImage.split("/").at(-1),
      )
    ).status,
    404,
  );
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await start();
  assert.deepEqual(await (await request()).json(), current);
  assert.equal((await fetch(origin + current.logoUrl)).status, 200);
});
test("Logo uploads enforce authorization before multipart parsing and reject spoofed, malformed, oversized, excessive and unsafe input", async () => {
  const before = await (await request()).json();
  assert.equal(
    (await uploadLogo(png, "image/png", { Cookie: "" })).status,
    401,
  );
  assert.equal(
    (await uploadLogo(png, "image/png", { "X-CSRF-Token": "" })).status,
    403,
  );
  assert.equal(
    (await uploadLogo(png, "image/png", { Origin: "https://hostile.example" }))
      .status,
    403,
  );
  for (const headers of [
    {},
    { Cookie: cookie, Origin: process.env.WEB_ORIGIN!, "X-CSRF-Token": "bad" },
  ] as Record<string, string>[]) {
    const response = await fetch(origin + "/api/admin/settings/logo", {
      method: "POST",
      headers: {
        "Content-Type": "multipart/form-data; boundary=broken",
        ...headers,
      },
      body: "malformed multipart",
    });
    assert.equal(response.status, "Cookie" in headers ? 403 : 401);
  }
  for (const [bytes, type] of [
    [Buffer.from("not an image"), "image/png"],
    [png.subarray(0, 28), "image/png"],
    [png, "image/jpeg"],
  ] as const)
    assert.equal((await uploadLogo(bytes, type)).status, 400);
  assert.equal(
    (await uploadLogo(Buffer.alloc(5 * 1024 * 1024 + 1), "image/png")).status,
    413,
  );
  const wide = await (
    await import("sharp")
  )
    .default({
      create: { width: 8193, height: 1, channels: 3, background: "green" },
    })
    .png()
    .toBuffer();
  assert.equal((await uploadLogo(wide)).status, 400);
  const excessive = new FormData();
  excessive.append(
    "logo",
    new Blob([new Uint8Array(png)], { type: "image/png" }),
    "first.png",
  );
  excessive.append(
    "logo",
    new Blob([new Uint8Array(png)], { type: "image/png" }),
    "second.png",
  );
  const response = await fetch(origin + "/api/admin/settings/logo", {
    method: "POST",
    headers: {
      Cookie: cookie,
      Origin: process.env.WEB_ORIGIN!,
      "X-CSRF-Token": csrf,
    },
    body: excessive,
  });
  assert.equal(response.status, 400);
  const fields = new FormData();
  fields.append("logoUrl", before.logoUrl);
  fields.append(
    "logo",
    new Blob([new Uint8Array(png)], { type: "image/png" }),
    "logo.png",
  );
  assert.equal(
    (
      await fetch(origin + "/api/admin/settings/logo", {
        method: "POST",
        headers: {
          Cookie: cookie,
          Origin: process.env.WEB_ORIGIN!,
          "X-CSRF-Token": csrf,
        },
        body: fields,
      })
    ).status,
    400,
  );
  assert.deepEqual(await (await request()).json(), before);
  assert.equal(
    (await fetch(origin + "/api/settings/logo/" + "a".repeat(32))).status,
    404,
  );
  assert.equal(
    (await fetch(origin + "/api/settings/logo/%2e%2e%2fsecret")).status,
    404,
  );
});
