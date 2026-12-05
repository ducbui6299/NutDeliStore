import sharp from "sharp";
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
        username: "gallery-owner",
        passwordHash: await hash("gallery-test-password", { type: argon2id }),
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
      username: "gallery-owner",
      password: "gallery-test-password",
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

const png = await sharp({
  create: { width: 32, height: 24, channels: 3, background: "#228833" },
})
  .png()
  .toBuffer();
async function product() {
  const category = await (
    await request("/categories", "POST", { name: "Hạt" })
  ).json();
  return (
    await request("/products", "POST", {
      name: "Hạnh nhân",
      description: "Mô tả giữ nguyên",
      categoryId: category.id,
    })
  ).json();
}
async function upload(
  id: string,
  revision: number,
  files = [{ bytes: png, type: "image/png", name: "../client.png" }],
  headers: Record<string, string> = {},
) {
  const form = new FormData();
  form.append("revision", String(revision));
  for (const file of files)
    form.append(
      "images",
      new Blob([new Uint8Array(file.bytes)], { type: file.type }),
      file.name,
    );
  return fetch(origin + "/api/admin/products/" + id + "/gallery", {
    method: "POST",
    headers: {
      Cookie: cookie,
      Origin: process.env.WEB_ORIGIN!,
      "X-CSRF-Token": csrf,
      ...headers,
    },
    body: form,
  });
}
test("Admin uploads a real image, reloads its default thumbnail and retrieves only referenced media", async () => {
  const item = await product();
  const response = await upload(item.id, 0);
  assert.equal(
    response.status,
    201,
    response.status === 201 ? undefined : JSON.stringify(await response.json()),
  );
  const saved = await response.json();
  assert.equal(saved.gallery.length, 1);
  assert.equal(saved.thumbnailId, saved.gallery[0].id);
  assert.equal(saved.revision, 1);
  assert.equal(saved.description, "Mô tả giữ nguyên");
  assert.match(
    saved.gallery[0].url,
    /^\/api\/admin\/products\/[a-f0-9]{24}\/gallery\/[a-f0-9]{32}$/,
  );
  const reloaded = await (await request("/products/" + item.id)).json();
  assert.deepEqual(reloaded.gallery, saved.gallery);
  const image = await fetch(origin + saved.gallery[0].url, {
    headers: { Cookie: cookie },
  });
  assert.equal(image.status, 200);
  assert.equal(image.headers.get("content-type"), "image/webp");
  assert.ok((await image.arrayBuffer()).byteLength > 0);
  assert.equal((await fetch(origin + saved.gallery[0].url)).status, 401);
  assert.equal(
    (await request("/products/" + item.id + "/gallery/" + "a".repeat(32)))
      .status,
    404,
  );
});

test("Admin chooses one thumbnail, reorders, removes the cover and returns a draft to an empty gallery", async () => {
  const item = await product();
  let saved = await (
    await upload(
      item.id,
      0,
      Array.from({ length: 3 }, () => ({
        bytes: png,
        type: "image/png",
        name: "ảnh.png",
      })),
    )
  ).json();
  const [a, b, c] = saved.gallery.map((image: { id: string }) => image.id);
  const choose = await request("/products/" + item.id + "/gallery", "PATCH", {
    revision: saved.revision,
    imageIds: [a, b, c],
    thumbnailId: b,
  });
  assert.equal(choose.status, 200);
  saved = await choose.json();
  assert.equal(saved.thumbnailId, b);
  saved = await (
    await request("/products/" + item.id + "/gallery", "PATCH", {
      revision: saved.revision,
      imageIds: [c, a, b],
    })
  ).json();
  assert.deepEqual(
    saved.gallery.map((image: { id: string }) => image.id),
    [c, a, b],
  );
  assert.equal(saved.thumbnailId, b);
  const deletedUrl = saved.gallery[2].url;
  saved = await (
    await request("/products/" + item.id + "/gallery", "PATCH", {
      revision: saved.revision,
      imageIds: [c, a],
    })
  ).json();
  assert.equal(saved.thumbnailId, c);
  assert.equal(
    (await fetch(origin + deletedUrl, { headers: { Cookie: cookie } })).status,
    404,
  );
  const reload = await (await request("/products/" + item.id)).json();
  assert.equal(reload.thumbnailId, c);
  saved = await (
    await request("/products/" + item.id + "/gallery", "PATCH", {
      revision: saved.revision,
      imageIds: [],
    })
  ).json();
  assert.deepEqual(saved.gallery, []);
  assert.equal(saved.thumbnailId, null);
  assert.equal(saved.description, "Mô tả giữ nguyên");
});

test("Valid JPEG PNG and WebP are decoded, re-encoded and stripped of uploaded metadata", async () => {
  const item = await product();
  const jpeg = await sharp(png)
    .jpeg()
    .withExif({ IFD0: { Artist: "private metadata" } })
    .toBuffer();
  const webp = await sharp(png).webp().toBuffer();
  const response = await upload(item.id, 0, [
    { bytes: jpeg, type: "image/jpeg", name: "customer.jpeg" },
    { bytes: png, type: "image/png", name: "customer.png" },
    { bytes: webp, type: "image/webp", name: "customer.webp" },
  ]);
  assert.equal(response.status, 201);
  const saved = await response.json();
  for (const image of saved.gallery) {
    const retrieved = await fetch(origin + image.url, {
      headers: { Cookie: cookie },
    });
    const metadata = await sharp(
      Buffer.from(await retrieved.arrayBuffer()),
    ).metadata();
    assert.equal(metadata.format, "webp");
    assert.deepEqual([metadata.width, metadata.height], [32, 24]);
    assert.equal(metadata.exif, undefined);
    assert.equal(metadata.xmp, undefined);
    assert.equal(metadata.icc, undefined);
    assert.equal(image.width, 32);
    assert.equal(image.height, 24);
  }
});

test("Unsafe, broken, over-size, over-dimension and excessive uploads leave the draft unchanged", async () => {
  const item = await product();
  const wide = await sharp({
    create: { width: 8193, height: 1, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const manyPixels = await sharp({
    create: { width: 6000, height: 5000, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const oversized = Buffer.alloc(5 * 1024 * 1024 + 1);
  png.copy(oversized);
  const invalids = [
    {
      bytes: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
      type: "image/png",
      name: "spoof.png",
      status: 400,
    },
    { bytes: png, type: "image/jpeg", name: "wrong.jpg", status: 400 },
    {
      bytes: png.subarray(0, 40),
      type: "image/png",
      name: "broken.png",
      status: 400,
    },
    { bytes: wide, type: "image/png", name: "wide.png", status: 400 },
    {
      bytes: manyPixels,
      type: "image/png",
      name: "huge-pixels.png",
      status: 400,
    },
    { bytes: oversized, type: "image/png", name: "large.png", status: 413 },
  ];
  for (const invalid of invalids) {
    const response = await upload(item.id, 0, [invalid]);
    assert.equal(response.status, invalid.status, invalid.name);
    assert.ok((await response.json()).error.code);
  }
  assert.equal(
    (
      await upload(
        item.id,
        0,
        Array.from({ length: 6 }, () => ({
          bytes: png,
          type: "image/png",
          name: "x.png",
        })),
      )
    ).status,
    400,
  );
  // One good file is processed before the invalid second file. No references commit on failure.
  assert.equal(
    (
      await upload(item.id, 0, [
        { bytes: png, type: "image/png", name: "good.png" },
        invalids[2]!,
      ])
    ).status,
    400,
  );
  const reloaded = await (await request("/products/" + item.id)).json();
  assert.deepEqual(reloaded.gallery, []);
  assert.equal(reloaded.thumbnailId, null);
  assert.equal(reloaded.revision, 0);
});

test("Multipart authorization and CSRF run before malformed upload parsing; mutations validate ownership and revision", async () => {
  const item = await product();
  const route = origin + "/api/admin/products/" + item.id + "/gallery";
  const malformed = {
    method: "POST",
    headers: { "Content-Type": "multipart/form-data" },
    body: "broken",
  };
  assert.equal((await fetch(route, malformed)).status, 401);
  assert.equal(
    (
      await fetch(route, {
        ...malformed,
        headers: {
          ...malformed.headers,
          Cookie: cookie,
          Origin: process.env.WEB_ORIGIN!,
        },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await fetch(route, {
        ...malformed,
        headers: {
          ...malformed.headers,
          Cookie: cookie,
          Origin: process.env.WEB_ORIGIN!,
          "X-CSRF-Token": csrf,
        },
      })
    ).status,
    400,
  );
  assert.equal(
    (await upload(item.id, 0, undefined, { Origin: "https://hostile.invalid" }))
      .status,
    403,
  );
  const saved = await (await upload(item.id, 0)).json();
  const image = saved.gallery[0].id;
  const other = await product();
  for (const body of [
    { revision: 1, imageIds: [image, image] },
    { revision: 1, imageIds: ["../not-an-image"] },
    { revision: 1, imageIds: [image], thumbnailId: "a".repeat(32) },
    { revision: 1, imageIds: [image], path: "D:/anything" },
    { revision: -1, imageIds: [image] },
    { revision: "1", imageIds: [image] },
    { imageIds: [image] },
  ])
    assert.equal(
      (await request("/products/" + item.id + "/gallery", "PATCH", body))
        .status,
      400,
    );
  assert.equal(
    (
      await request("/products/" + other.id + "/gallery", "PATCH", {
        revision: 0,
        imageIds: [image],
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await request("/products/" + item.id + "/gallery", "PATCH", {
        revision: 0,
        imageIds: [],
      })
    ).status,
    409,
  );
  assert.equal((await upload(item.id, 0)).status, 409);
  for (const headers of [
    { "X-CSRF-Token": "" },
    { "X-CSRF-Token": "wrong" },
    { Origin: "https://hostile.invalid" },
  ] as Record<string, string>[]) {
    assert.equal(
      (
        await request(
          "/products/" + item.id + "/gallery",
          "PATCH",
          { revision: 1, imageIds: [] },
          headers,
        )
      ).status,
      403,
    );
  }
  assert.equal(
    (
      await fetch(route, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      })
    ).status,
    401,
  );
  assert.equal(
    (await request("/products/" + item.id + "/gallery/%2e%2e%2fsecret")).status,
    400,
  );
  const reloaded = await (await request("/products/" + item.id)).json();
  assert.equal(reloaded.gallery.length, 1);
  assert.equal(reloaded.thumbnailId, image);
});

test("Concurrent uploads cannot exceed five images and concurrent thumbnail removal cannot overwrite another choice", async () => {
  const item = await product();
  let saved = await (
    await upload(
      item.id,
      0,
      Array.from({ length: 4 }, () => ({
        bytes: png,
        type: "image/png",
        name: "x.png",
      })),
    )
  ).json();
  const uploads = await Promise.all([
    upload(item.id, saved.revision),
    upload(item.id, saved.revision),
  ]);
  assert.deepEqual(
    uploads.map((response) => response.status).sort(),
    [201, 409],
  );
  saved = await (await request("/products/" + item.id)).json();
  assert.equal(saved.gallery.length, 5);
  assert.equal((await upload(item.id, saved.revision)).status, 400);
  const ids = saved.gallery.map((image: { id: string }) => image.id);
  const mutations = await Promise.all([
    request("/products/" + item.id + "/gallery", "PATCH", {
      revision: saved.revision,
      imageIds: ids,
      thumbnailId: ids[3],
    }),
    request("/products/" + item.id + "/gallery", "PATCH", {
      revision: saved.revision,
      imageIds: ids.slice(1),
    }),
  ]);
  assert.deepEqual(
    mutations.map((response) => response.status).sort(),
    [200, 409],
  );
  const reloaded = await (await request("/products/" + item.id)).json();
  assert.ok(
    reloaded.gallery.some(
      (image: { id: string }) => image.id === reloaded.thumbnailId,
    ),
  );
  assert.equal(reloaded.revision, 3);
});

test("The inclusive five MB boundary accepts a decodable image and strips trailing uploaded bytes", async () => {
  const item = await product();
  const exact = Buffer.alloc(5 * 1024 * 1024);
  png.copy(exact);
  const response = await upload(item.id, 0, [
    { bytes: exact, type: "image/png", name: "exact.png" },
  ]);
  assert.equal(response.status, 201);
  const saved = await response.json();
  const image = await fetch(origin + saved.gallery[0].url, {
    headers: { Cookie: cookie },
  });
  assert.ok((await image.arrayBuffer()).byteLength < 5 * 1024 * 1024);
});

test("Stored gallery references, thumbnail choice and processed image bytes survive an API restart", async () => {
  const item = await product();
  const saved = await (
    await upload(item.id, 0, [
      { bytes: png, type: "image/png", name: "one.png" },
      { bytes: png, type: "image/png", name: "two.png" },
    ])
  ).json();
  const selected = saved.gallery[1];
  const choice = await request("/products/" + item.id + "/gallery", "PATCH", {
    revision: saved.revision,
    imageIds: saved.gallery.map((image: { id: string }) => image.id),
    thumbnailId: selected.id,
  });
  assert.equal(choice.status, 200);
  const before = Buffer.from(
    await (
      await fetch(origin + selected.url, { headers: { Cookie: cookie } })
    ).arrayBuffer(),
  );
  await new Promise<void>((resolve) => server.close(() => resolve()));
  server = createServer(
    createApp(client.db(databaseName), { webOrigin: process.env.WEB_ORIGIN! }),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  origin = "http://127.0.0.1:" + address.port;
  const reloaded = await (await request("/products/" + item.id)).json();
  assert.equal(reloaded.thumbnailId, selected.id);
  assert.deepEqual(reloaded.gallery, saved.gallery);
  const response = await fetch(origin + selected.url, {
    headers: { Cookie: cookie },
  });
  assert.equal(response.status, 200);
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), before);
});

test("Gallery and variant edits share the revision guard and preserve each others owned fields", async () => {
  const item = await product();
  const variant = {
    label: "Túi 250g",
    price: 65000,
    active: true,
    mode: "in-stock",
    stock: 3,
  };
  const responses = await Promise.all([
    upload(item.id, 0),
    request("/products/" + item.id + "/variants", "POST", {
      revision: 0,
      ...variant,
    }),
  ]);
  assert.deepEqual(
    responses.map((response) => response.status).sort(),
    [201, 409],
  );
  let saved = await (await request("/products/" + item.id)).json();
  if (responses[0]!.status === 409)
    assert.equal((await upload(item.id, saved.revision)).status, 201);
  else
    assert.equal(
      (
        await request("/products/" + item.id + "/variants", "POST", {
          revision: saved.revision,
          ...variant,
        })
      ).status,
      201,
    );
  saved = await (await request("/products/" + item.id)).json();
  assert.equal(saved.gallery.length, 1);
  assert.equal(saved.thumbnailId, saved.gallery[0].id);
  assert.equal(saved.variants.length, 1);
  assert.equal(saved.variants[0].stock, 3);
  assert.equal(saved.priceFrom, 65000);
  assert.equal(saved.description, "Mô tả giữ nguyên");
  const changed = await request("/products/" + item.id + "/gallery", "PATCH", {
    revision: saved.revision,
    imageIds: [],
  });
  assert.equal(changed.status, 200);
  const withoutImages = await changed.json();
  assert.deepEqual(withoutImages.variants, saved.variants);
  assert.equal(withoutImages.priceFrom, 65000);
});
