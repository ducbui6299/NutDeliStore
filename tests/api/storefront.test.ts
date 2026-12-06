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
let server: Server, origin: string, cookie: string, csrf: string;
before(async () => {
  await client.connect();
  await client
    .db(databaseName)
    .collection<{ _id: string; [key: string]: unknown }>("admins")
    .replaceOne(
      { _id: "owner" },
      {
        _id: "owner",
        username: "store-owner",
        passwordHash: await hash("store-test-password", { type: argon2id }),
        authVersion: 1,
      },
      { upsert: true },
    );
  server = createServer(
    createApp(client.db(databaseName), { webOrigin: process.env.WEB_ORIGIN! }),
  );
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  origin = "http://127.0.0.1:" + address.port;
});
beforeEach(async () => {
  await Promise.all(
    ["products", "categories", "adminLoginAttempts"].map((name) =>
      client.db(databaseName).collection(name).deleteMany({}),
    ),
  );
  const login = await fetch(origin + "/api/admin/login", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: process.env.WEB_ORIGIN!,
      "X-CSRF-Token": "login",
    },
    body: JSON.stringify({
      username: "store-owner",
      password: "store-test-password",
    }),
  });
  assert.equal(login.status, 200);
  cookie = login.headers.get("set-cookie")!.split(";")[0]!;
  csrf = (await login.json()).csrfToken;
});
after(async () => {
  if (server)
    await new Promise<void>((resolve) => server.close(() => resolve()));
  await client.close();
});
async function admin(path: string, method = "GET", body?: unknown) {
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
async function draft() {
  const category = await (
    await admin("/categories", "POST", { name: "Hạt" })
  ).json();
  return (
    await admin("/products", "POST", {
      name: "Hạnh nhân",
      description: "Thành phần: hạt\n<script>không chạy</script>",
      categoryId: category.id,
    })
  ).json();
}
const png = await sharp({
  create: { width: 20, height: 20, channels: 3, background: "green" },
})
  .png()
  .toBuffer();
async function ready() {
  let p = await draft();
  p = await (
    await admin(`/products/${p.id}/variants`, "POST", {
      revision: p.revision,
      label: "250 g",
      price: 25000,
      active: true,
      mode: "in-stock",
      stock: 0,
    })
  ).json();
  const form = new FormData();
  form.append("revision", String(p.revision));
  form.append(
    "images",
    new Blob([new Uint8Array(png)], { type: "image/png" }),
    "hat.png",
  );
  return (
    await fetch(origin + `/api/admin/products/${p.id}/gallery`, {
      method: "POST",
      headers: {
        Cookie: cookie,
        Origin: process.env.WEB_ORIGIN!,
        "X-CSRF-Token": csrf,
      },
      body: form,
    })
  ).json();
}
test("Admin publishes a complete Product; public detail exposes only offered variants and safe media", async () => {
  let p = await draft();
  assert.equal(
    (await admin(`/products/${p.id}/publish`, "POST", { revision: p.revision }))
      .status,
    400,
  );
  p = await ready();
  assert.equal((await fetch(origin + `/api/products/${p.id}`)).status, 404);
  assert.equal(
    (await fetch(origin + `/api/products/${p.id}/gallery/${p.gallery[0].id}`))
      .status,
    404,
  );
  const publish = await admin(`/products/${p.id}/publish`, "POST", {
    revision: p.revision,
  });
  assert.equal(publish.status, 200);
  p = await publish.json();
  const detail = await (await fetch(origin + `/api/products/${p.id}`)).json();
  assert.equal(
    detail.description,
    "Thành phần: hạt\n<script>không chạy</script>",
  );
  assert.equal(detail.priceFrom, 25000);
  assert.equal(detail.variants[0].available, false);
  for (const key of [
    "inventoryBalance",
    "stock",
    "revision",
    "status",
    "createdAt",
    "active",
  ])
    assert.equal(JSON.stringify(detail).includes('"' + key + '"'), false, key);
  assert.equal((await fetch(origin + detail.gallery[0].url)).status, 200);
  await admin(`/products/${p.id}`, "PATCH", { status: "hidden" });
  assert.equal((await fetch(origin + `/api/products/${p.id}`)).status, 404);
  assert.equal((await fetch(origin + detail.gallery[0].url)).status, 404);
});

test("Public paging is bounded, counts published Products only and accepts short, empty and beyond-end pages", async () => {
  const p = await ready();
  await admin(`/products/${p.id}/publish`, "POST", { revision: p.revision });
  const db = client.db(databaseName),
    template = await db.collection("products").findOne({});
  assert.ok(template);
  await db.collection("products").insertMany(
    Array.from({ length: 9 }, (_, i) => {
      const { _id, ...fields } = template;
      void _id;
      return { ...fields, name: "Hạt " + i };
    }),
  );
  await draft();
  let response = await fetch(origin + "/api/products?limit=20"),
    page = await response.json();
  assert.equal(response.status, 200);
  assert.equal(page.items.length, 10);
  assert.equal(page.total, 10);
  assert.equal(page.totalPages, 1);
  assert.equal(page.limit, 20);
  assert.deepEqual(Object.keys(page.items[0]).sort(), [
    "categoryId",
    "id",
    "name",
    "priceFrom",
    "thumbnail",
  ]);
  await db.collection("products").insertMany(
    Array.from({ length: 17 }, (_, i) => {
      const { _id, ...fields } = template;
      void _id;
      return { ...fields, name: "Thêm " + i };
    }),
  );
  page = await (await fetch(origin + "/api/products")).json();
  assert.equal(page.limit, 24);
  assert.equal(page.items.length, 24);
  assert.equal(page.total, 27);
  assert.equal(page.totalPages, 2);
  const last = await (await fetch(origin + "/api/products?page=2")).json();
  assert.equal(last.items.length, 3);
  assert.equal(
    new Set([...page.items, ...last.items].map((p) => p.id)).size,
    27,
  );
  page = await (await fetch(origin + "/api/products?page=5&limit=20")).json();
  assert.deepEqual(page.items, []);
  assert.equal(page.page, 5);
  assert.equal(page.totalPages, 2);
  for (const query of [
    "limit=0",
    "limit=-1",
    "limit=1.5",
    "limit=101",
    "limit=all",
    "limit=1&limit=2",
    "page=0",
    "page=1.5",
    "page=9007199254740999",
    "page=1000002&limit=1",
    "page=1&page=2",
    "limit[x]=3",
  ]) {
    response = await fetch(origin + "/api/products?" + query);
    assert.equal(response.status, 400, query);
  }
  page = await (await fetch(origin + "/api/products?limit=100")).json();
  assert.equal(page.items.length, 27);
  assert.equal(page.limit, 100);
  await db.collection("products").deleteMany({});
  page = await (await fetch(origin + "/api/products")).json();
  assert.deepEqual(page, {
    items: [],
    page: 1,
    limit: 24,
    total: 0,
    totalPages: 0,
  });
});

test("Publication validates Category, gallery membership and active variant configuration", async () => {
  const p = await ready();
  const db = client.db(databaseName);
  const original = await db.collection("products").findOne({});
  assert.ok(original);
  const malformed = [
    { categoryId: "a".repeat(24) },
    { gallery: [] },
    {
      gallery: [
        ...original.gallery,
        ...original.gallery,
        ...original.gallery,
        ...original.gallery,
        ...original.gallery,
        ...original.gallery,
      ],
    },
    { thumbnailId: "a".repeat(32) },
    { variants: [] },
    {
      variants: original.variants.map((v: Record<string, unknown>) => ({
        ...v,
        active: false,
      })),
    },
    {
      variants: original.variants.map((v: Record<string, unknown>) => ({
        ...v,
        price: -1,
      })),
    },
    {
      variants: original.variants.map((v: Record<string, unknown>) => ({
        ...v,
        mode: "pre-order",
        preparationEstimate: "",
      })),
    },
  ];
  for (const invalid of malformed) {
    await db
      .collection("products")
      .replaceOne({ _id: original._id }, { ...original, ...invalid });
    assert.equal(
      (
        await admin(`/products/${p.id}/publish`, "POST", {
          revision: p.revision,
        })
      ).status,
      400,
    );
    assert.equal((await fetch(origin + `/api/products/${p.id}`)).status, 404);
  }
  await db.collection("products").replaceOne({ _id: original._id }, original);
  assert.equal(
    (
      await admin(`/products/${p.id}/publish`, "POST", {
        revision: p.revision + 1,
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await fetch(origin + `/api/admin/products/${p.id}/publish`, {
        method: "POST",
      })
    ).status,
    401,
  );
  assert.equal(
    (await admin(`/products/${p.id}`, "PATCH", { status: "published" })).status,
    400,
  );
});

test("Published gallery and last active variant remain valid across publication races", async () => {
  for (const mutation of ["gallery", "variant"]) {
    for (let attempt = 0; attempt < 3; attempt++) {
      let p = await ready();
      const path =
        `/products/${p.id}/` +
        (mutation === "gallery" ? "gallery" : "variants/" + p.variants[0].id);
      const body =
        mutation === "gallery"
          ? { revision: p.revision, imageIds: [] }
          : {
              revision: p.revision,
              label: "250 g",
              price: 25000,
              active: false,
              mode: "in-stock",
              stock: 0,
            };
      const results = await Promise.all([
        admin(`/products/${p.id}/publish`, "POST", { revision: p.revision }),
        admin(path, "PATCH", body),
      ]);
      const statuses = results.map((r) => r.status);
      assert.equal(statuses.filter((status) => status === 200).length, 1);
      assert.ok(statuses.every((status) => [200, 400, 409].includes(status)));
      const publicResponse = await fetch(origin + `/api/products/${p.id}`);
      p = await (await admin(`/products/${p.id}`)).json();
      if (p.status === "published") {
        assert.equal(publicResponse.status, 200);
        const detail = await publicResponse.json();
        assert.equal(detail.gallery.length, 1);
        assert.equal(detail.variants.length, 1);
        assert.equal(
          (
            await admin(`/products/${p.id}/gallery`, "PATCH", {
              revision: p.revision,
              imageIds: [],
            })
          ).status,
          400,
        );
        assert.equal(
          (
            await admin(
              `/products/${p.id}/variants/${p.variants[0].id}`,
              "PATCH",
              {
                revision: p.revision,
                label: "250 g",
                price: 25000,
                active: false,
                mode: "in-stock",
                stock: 0,
              },
            )
          ).status,
          400,
        );
      } else assert.equal(publicResponse.status, 404);
    }
  }
});

test("Concurrent edits to two published active variants and gallery images preserve a valid Product", async () => {
  let p = await ready();
  p = await (
    await admin(`/products/${p.id}/variants`, "POST", {
      revision: p.revision,
      label: "Đặt trước",
      price: 45000,
      active: true,
      mode: "pre-order",
      preparationEstimate: "2 ngày",
    })
  ).json();
  const form = new FormData();
  form.append("revision", String(p.revision));
  form.append(
    "images",
    new Blob([new Uint8Array(png)], { type: "image/png" }),
    "hat.png",
  );
  p = await (
    await fetch(origin + `/api/admin/products/${p.id}/gallery`, {
      method: "POST",
      headers: {
        Cookie: cookie,
        Origin: process.env.WEB_ORIGIN!,
        "X-CSRF-Token": csrf,
      },
      body: form,
    })
  ).json();
  p = await (
    await admin(`/products/${p.id}/publish`, "POST", { revision: p.revision })
  ).json();
  const edits = await Promise.all(
    p.variants.map(
      (v: { id: string; label: string; price: number; mode: string }) =>
        admin(`/products/${p.id}/variants/${v.id}`, "PATCH", {
          revision: p.revision,
          label: v.label,
          price: v.price,
          active: false,
          mode: v.mode,
          ...(v.mode === "in-stock"
            ? { stock: 0 }
            : { preparationEstimate: "2 ngày" }),
        }),
    ),
  );
  assert.deepEqual(edits.map((r) => r.status).sort(), [200, 409]);
  let detail = await (await fetch(origin + `/api/products/${p.id}`)).json();
  assert.equal(detail.variants.length, 1);
  assert.ok([25000, 45000].includes(detail.priceFrom));
  p = await (await admin(`/products/${p.id}`)).json();
  const galleryEdits = await Promise.all(
    p.gallery.map((image: { id: string }) =>
      admin(`/products/${p.id}/gallery`, "PATCH", {
        revision: p.revision,
        imageIds: [image.id],
      }),
    ),
  );
  assert.deepEqual(galleryEdits.map((r) => r.status).sort(), [200, 409]);
  detail = await (await fetch(origin + `/api/products/${p.id}`)).json();
  assert.equal(detail.gallery.length, 1);
  for (const image of p.gallery)
    assert.equal(
      (await fetch(origin + `/api/products/${p.id}/gallery/${image.id}`))
        .status,
      image.id === detail.gallery[0].id ? 200 : 404,
    );
});

test("Successful publication, variant and gallery changes emit identity-only audit events; rejected writes emit none", async () => {
  const lines: string[] = [];
  const output = console.info;
  console.info = (...values: unknown[]) => {
    lines.push(values.join(" "));
  };
  try {
    let p = await ready();
    const variantId = p.variants[0].id;
    const input = {
      label: "Private variant name",
      price: 32000,
      active: true,
      mode: "in-stock",
      stock: 7,
    };
    const changed = await admin(
      `/products/${p.id}/variants/${variantId}`,
      "PATCH",
      { ...input, revision: p.revision },
    );
    assert.equal(changed.status, 200);
    p = await changed.json();
    const published = await admin(`/products/${p.id}/publish`, "POST", {
      revision: p.revision,
    });
    assert.equal(published.status, 200);
    p = await published.json();
    const form = new FormData();
    form.append("revision", String(p.revision));
    form.append(
      "images",
      new Blob([new Uint8Array(png)], { type: "image/png" }),
      "private-name.png",
    );
    const uploaded = await fetch(
      origin + `/api/admin/products/${p.id}/gallery`,
      {
        method: "POST",
        headers: {
          Cookie: cookie,
          Origin: process.env.WEB_ORIGIN!,
          "X-CSRF-Token": csrf,
        },
        body: form,
      },
    );
    assert.equal(uploaded.status, 201);
    p = await uploaded.json();
    const ids = p.gallery.map((image: { id: string }) => image.id).reverse();
    for (const imageIds of [ids, ids.slice(0, 1)]) {
      const changedGallery = await admin(`/products/${p.id}/gallery`, "PATCH", {
        revision: p.revision,
        imageIds,
        thumbnailId: imageIds[0],
      });
      assert.equal(changedGallery.status, 200);
      p = await changedGallery.json();
    }
    const audit = () =>
      lines
        .map((line) => JSON.parse(line))
        .filter((entry) =>
          [
            "product_published",
            "variant_created",
            "variant_updated",
            "product_gallery_uploaded",
            "product_gallery_updated",
          ].includes(entry.event),
        );
    assert.deepEqual(audit(), [
      { event: "variant_created", productId: p.id, variantId },
      { event: "product_gallery_uploaded", productId: p.id },
      { event: "variant_updated", productId: p.id, variantId },
      { event: "product_published", productId: p.id },
      { event: "product_gallery_uploaded", productId: p.id },
      { event: "product_gallery_updated", productId: p.id },
      { event: "product_gallery_updated", productId: p.id },
    ]);
    const count = lines.length;
    assert.equal(
      (
        await admin(`/products/${p.id}/publish`, "POST", {
          revision: p.revision - 1,
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await admin(`/products/${p.id}/variants`, "POST", {
          ...input,
          revision: p.revision,
          price: -1,
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await admin(`/products/${p.id}/variants/${variantId}`, "PATCH", {
          ...input,
          revision: p.revision - 1,
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await admin(`/products/${p.id}/gallery`, "PATCH", {
          revision: p.revision,
          imageIds: [],
        })
      ).status,
      400,
    );
    const rejectedForm = new FormData();
    rejectedForm.append("revision", String(p.revision - 1));
    rejectedForm.append(
      "images",
      new Blob([new Uint8Array(png)], { type: "image/png" }),
      "private-name.png",
    );
    assert.equal(
      (
        await fetch(origin + `/api/admin/products/${p.id}/gallery`, {
          method: "POST",
          headers: {
            Cookie: cookie,
            Origin: process.env.WEB_ORIGIN!,
            "X-CSRF-Token": csrf,
          },
          body: rejectedForm,
        })
      ).status,
      409,
    );
    assert.equal(lines.length, count);
  } finally {
    console.info = output;
  }
});
