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
test("Admin creates, reloads and edits a Category through the protected HTTP API", async () => {
  const response = await request("/categories", "POST", {
    name: "Hạt dinh dưỡng",
  });
  assert.equal(response.status, 201);
  const created = await response.json();
  assert.match(created.id, /^[a-f0-9]{24}$/);
  const update = await request("/categories/" + created.id, "PATCH", {
    name: "Granola và hạt",
  });
  assert.equal(update.status, 200);
  const loaded = await request("/categories/" + created.id);
  assert.equal((await loaded.json()).name, "Granola và hạt");
  const listed = await request("/categories");
  assert.equal(listed.headers.get("cache-control"), "no-store");
  const page = await listed.json();
  assert.equal(page.limit, 50);
  assert.equal(page.total, 1);
  assert.equal(page.totalPages, 1);
  assert.equal(page.items[0].id, created.id);
});

test("Product drafts retain multiline plain text, valid Category and identity when edited or hidden", async () => {
  const category = await (
    await request("/categories", "POST", { name: "Hạt" })
  ).json();
  const input = {
    name: '<script>alert("text")</script>',
    description: "Thành phần: hạnh nhân\nKhối lượng: 250g\nBảo quản nơi mát",
    categoryId: category.id,
  };
  const createdResponse = await request("/products", "POST", input);
  assert.equal(createdResponse.status, 201);
  const created = await createdResponse.json();
  assert.equal(created.status, "draft");
  assert.deepEqual(
    Object.fromEntries(Object.keys(input).map((key) => [key, created[key]])),
    input,
  );
  const changed = await request("/products/" + created.id, "PATCH", {
    name: "Hạnh nhân rang",
    description: input.description + "\nKhông thêm đường",
  });
  assert.equal(changed.status, 200);
  const hidden = await request("/products/" + created.id, "PATCH", {
    status: "hidden",
  });
  assert.equal(hidden.status, 200);
  const reloaded = await (await request("/products/" + created.id)).json();
  assert.equal(reloaded.id, created.id);
  assert.equal(reloaded.name, "Hạnh nhân rang");
  assert.equal(reloaded.status, "hidden");
  assert.equal(reloaded.categoryId, category.id);
  assert.equal(reloaded.description, input.description + "\nKhông thêm đường");
  const publicList = await fetch(origin + "/api/products");
  assert.equal(publicList.status, 200);
  assert.deepEqual((await publicList.json()).items, []);
  assert.equal(
    (await fetch(origin + "/api/products/" + created.id)).status,
    404,
  );
  const listed = await (await request("/products?status=hidden")).json();
  assert.equal(listed.total, 1);
  assert.equal(listed.items[0].id, created.id);
  assert.equal(listed.items[0].description, undefined);
});

test("Product pages are bounded and globally filtered/sorted, including short, empty and beyond-end pages", async () => {
  const category = await (
    await request("/categories", "POST", { name: "Hạt" })
  ).json();
  const { ObjectId } = await import("mongodb");
  const at = new Date("2026-01-01T00:00:00Z");
  await client
    .db(databaseName)
    .collection("products")
    .insertMany(
      Array.from({ length: 137 }, (_, index) => ({
        _id: new ObjectId(index.toString(16).padStart(24, "0")),
        name: index < 10 ? "Nhóm mười" : "Sản phẩm",
        description: "Riêng tư",
        categoryId: category.id,
        status: index < 10 ? "hidden" : "draft",
        createdAt: at,
        updatedAt: at,
      })),
    );
  const defaultPage = await (await request("/products")).json();
  assert.equal(defaultPage.items.length, 50);
  assert.equal(defaultPage.limit, 50);
  assert.equal(defaultPage.total, 137);
  assert.equal(defaultPage.totalPages, 3);
  const capped = await (await request("/products?limit=100")).json();
  assert.equal(capped.items.length, 100);
  const ten = await (
    await request("/products?limit=20&q=" + encodeURIComponent("Nhóm mười"))
  ).json();
  assert.equal(ten.items.length, 10);
  assert.equal(ten.total, 10);
  assert.equal(ten.totalPages, 1);
  assert.equal(ten.limit, 20);
  const empty = await (await request("/products?limit=20&q=missing")).json();
  assert.deepEqual([empty.items, empty.total, empty.totalPages], [[], 0, 0]);
  const partial = await (await request("/products?page=7&limit=20")).json();
  assert.equal(partial.items.length, 17);
  assert.equal(partial.totalPages, 7);
  const beyond = await (await request("/products?page=8&limit=20")).json();
  assert.deepEqual([beyond.items, beyond.page, beyond.total], [[], 8, 137]);
  const asc = await (
    await request(
      "/products?sort=name-asc&status=draft&limit=20&page=2&categoryId=" +
        category.id,
    )
  ).json();
  assert.equal(asc.total, 127);
  assert.equal(asc.items[0].id, "00000000000000000000001e");
  assert.equal(asc.items[19].id, "000000000000000000000031");
  const literal = await (
    await request("/products?q=" + encodeURIComponent(".*"))
  ).json();
  assert.equal(literal.total, 0);
});
test("Category lists also enforce finite pages and correct short/empty metadata", async () => {
  const at = new Date();
  await client
    .db(databaseName)
    .collection("categories")
    .insertMany(
      Array.from({ length: 110 }, (_, index) => ({
        name: "Nhóm " + String(index).padStart(3, "0"),
        createdAt: at,
        updatedAt: at,
      })),
    );
  const first = await (await request("/categories")).json();
  assert.equal(first.items.length, 50);
  assert.equal(first.totalPages, 3);
  const short = await (await request("/categories?page=6&limit=20")).json();
  assert.equal(short.items.length, 10);
  assert.equal(short.total, 110);
  const beyond = await (await request("/categories?page=7&limit=20")).json();
  assert.deepEqual(beyond.items, []);
  const noMatch = await (await request("/categories?q=none")).json();
  assert.equal(noMatch.totalPages, 0);
});
test("invalid query bounds and ambiguous/operators values are rejected on every list", async () => {
  for (const route of ["/products", "/categories"])
    for (const query of [
      "limit=0",
      "limit=-1",
      "limit=1.5",
      "limit=101",
      "limit=all",
      "limit=999999999999999999999999",
      "limit=20&limit=10",
      "limit[]=20",
      "limit[x]=1",
      "page=0",
      "page=-1",
      "page=NaN",
      "page=1.2",
      "page=9007199254740992",
      "page=1000002&limit=1",
      "page=1&page=2",
      "q[x]=1",
      "q=a&q=b",
      "$where=true",
    ]) {
      const response = await request(route + "?" + query);
      assert.equal(response.status, 400, route + "?" + query);
      assert.ok((await response.json()).error.code);
      assert.equal(response.headers.get("cache-control"), "no-store");
    }
});
test("management validates writable fields, IDs and Category relations, and enforces auth/CSRF", async () => {
  const category = await (
    await request("/categories", "POST", { name: "Hạt" })
  ).json();
  const valid = { name: "Hạnh nhân", description: "", categoryId: category.id };
  for (const body of [
    { ...valid, categoryId: "000000000000000000000000" },
    { ...valid, categoryId: "bad" },
    { ...valid, name: 4 },
    { ...valid, name: " " },
    { ...valid, name: "a".repeat(161) },
    { ...valid, description: "a".repeat(10001) },
    { ...valid, description: [] },
    { ...valid, status: "published" },
    { ...valid, _id: "attacker" },
    { ...valid, $set: { name: "attacker" } },
  ])
    assert.equal((await request("/products", "POST", body)).status, 400);
  for (const body of [
    { name: "" },
    { name: "a".repeat(101) },
    { name: [] },
    { name: "Hạt", extra: true },
  ])
    assert.equal((await request("/categories", "POST", body)).status, 400);
  const product = await (await request("/products", "POST", valid)).json();
  for (const body of [
    {},
    { status: "published" },
    { createdAt: new Date() },
    { categoryId: "000000000000000000000000" },
    { name: null },
  ])
    assert.equal(
      (await request("/products/" + product.id, "PATCH", body)).status,
      400,
    );
  for (const route of ["/products/bad", "/categories/bad"])
    assert.equal((await request(route)).status, 400);
  assert.equal(
    (await request("/products/000000000000000000000000")).status,
    404,
  );
  for (const route of ["/products", "/categories"]) {
    assert.equal((await fetch(origin + "/api/admin" + route)).status, 401);
    assert.equal(
      (await request(route, "POST", valid, { "X-CSRF-Token": "" })).status,
      403,
    );
    assert.equal(
      (await request(route, "POST", valid, { "X-CSRF-Token": "wrong" })).status,
      403,
    );
    assert.equal(
      (
        await request(route, "POST", valid, {
          Origin: "http://untrusted.invalid",
        })
      ).status,
      403,
    );
  }
  assert.equal(
    (await request("/products/" + product.id, "DELETE")).status,
    404,
  );
  assert.equal(
    (await (await request("/products/" + product.id)).json()).name,
    "Hạnh nhân",
  );
});

test("search treats regex syntax as literal Product/Category text", async () => {
  const name = "(hạt)+ [rang] .*";
  const category = await (
    await request("/categories", "POST", { name })
  ).json();
  await request("/products", "POST", {
    name,
    description: "",
    categoryId: category.id,
  });
  for (const route of ["/categories", "/products"]) {
    const exact = await request(route + "?q=" + encodeURIComponent("(hạt)+"));
    assert.equal(exact.status, 200);
    const body = await exact.json();
    assert.equal(body.total, 1);
    assert.equal(body.items[0].name, name);
    const absent = await request(route + "?q=" + encodeURIComponent("(hạt)*"));
    assert.equal(absent.status, 200);
    assert.equal((await absent.json()).total, 0);
  }
});

test("malformed percent-encoded management IDs return a safe validation error", async () => {
  for (const route of ["/products/%E0%A4%A", "/categories/%E0%A4%A"]) {
    const response = await request(route);
    assert.equal(response.status, 400);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal((await response.json()).error.code, "INVALID_CATALOG_INPUT");
  }
});
