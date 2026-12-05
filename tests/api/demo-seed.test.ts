import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer, type Server } from "node:http";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { randomBytes } from "node:crypto";
import { MongoClient } from "mongodb";
import { hash, argon2id } from "argon2";
import sharp from "sharp";
import { createApp } from "../../apps/api/src/app.js";
import type { AdminProduct, PublicProduct } from "@nutdeli/contracts";
const execute = promisify(execFile);

test("Demo CLI inserts ten Products once and preserves purchased stock, owner edits, logo, orders and active credentials", async () => {
  assert.match(process.env.MONGODB_DB!, /^nutdeli_test(?:_|$)/);
  const client = new MongoClient(process.env.MONGODB_URI!);
  let server: Server | undefined;
  try {
    await client.connect();
    const db = client.db(process.env.MONGODB_DB);
    for (const collection of [
      "products",
      "categories",
      "settings",
      "orders",
      "admins",
      "adminSessions",
      "adminLoginAttempts",
    ])
      await db.collection(collection).deleteMany({});
    const password = randomBytes(24).toString("base64url");
    await db
      .collection("admins")
      .insertOne({
        username: "demo-owner",
        passwordHash: await hash(password, { type: argon2id }),
        authVersion: 1,
      });
    const seed = () =>
      execute(process.execPath, [
        "--env-file=.env.test",
        "--import",
        "tsx",
        "scripts/seed-demo.ts",
      ]);
    await seed();
    server = createServer(
      createApp(db, { webOrigin: process.env.WEB_ORIGIN! }),
    );
    await new Promise<void>((resolve) =>
      server!.listen(0, "127.0.0.1", resolve),
    );
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const origin = "http://127.0.0.1:" + address.port;
    async function request(
      path: string,
      method = "GET",
      body?: unknown,
      headers: Record<string, string> = {},
    ) {
      const response = await fetch(origin + path, {
        method,
        headers: {
          ...(body ? { "Content-Type": "application/json" } : {}),
          ...headers,
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      assert.ok(response.ok, `${method} ${path}: ${response.status}`);
      return response;
    }
    const login = () =>
      request(
        "/api/admin/login",
        "POST",
        { username: "demo-owner", password },
        { Origin: process.env.WEB_ORIGIN!, "X-CSRF-Token": "login" },
      );
    const signedIn = await login();
    const cookie = signedIn.headers.get("set-cookie")!.split(";")[0];
    const session = await (
      await request("/api/admin/session", "GET", undefined, { Cookie: cookie })
    ).json();
    const headers = {
      Cookie: cookie,
      Origin: process.env.WEB_ORIGIN!,
      "X-CSRF-Token": session.csrfToken,
    };
    const admin = () =>
      request("/api/admin/products?limit=20", "GET", undefined, headers).then(
        (r) => r.json(),
      );
    assert.equal((await admin()).total, 10);
    const publicPage = await (await request("/api/products?limit=20")).json();
    assert.equal(publicPage.total, 8);
    const selected: PublicProduct = await (
      await request("/api/products/" + publicPage.items[0].id)
    ).json();
    assert.equal(selected.gallery.length, 2);
    assert.ok(selected.variants.some((v) => v.mode === "pre-order"));
    const imageUrl = selected.gallery[0].url;
    const imageBefore = Buffer.from(
      await (await request(imageUrl)).arrayBuffer(),
    );
    assert.equal((await sharp(imageBefore).metadata()).format, "webp");
    const inStock = selected.variants.find((v) => v.mode === "in-stock")!;
    assert.equal(inStock.mode, "in-stock");
    const lines = [
      { productId: selected.id, variantId: inStock.id, quantity: 1 },
    ];
    const quote = await (
      await request("/api/cart/quote", "POST", { lines })
    ).json();
    const receiptSecret = randomBytes(32).toString("hex");
    const purchase = await (
      await request("/api/orders", "POST", {
        lines,
        acceptedFingerprint: quote.fingerprint,
        attemptKey: randomBytes(32).toString("hex"),
        receiptSecret,
        recipient: {
          name: "Khách thử seed",
          phone: "0901234567",
          address: "12 Đường thử, Thành phố thử",
        },
      })
    ).json();
    const readOrder = () =>
      request("/api/orders/" + purchase.code, "GET", undefined, {
        "X-Receipt-Secret": receiptSecret,
      }).then((r) => r.json());
    const orderBefore = await readOrder();
    await request(
      "/api/admin/products/" + selected.id,
      "PATCH",
      { name: "Tên do chủ shop sửa" },
      headers,
    );
    await request(
      "/api/admin/categories/" + selected.categoryId,
      "PATCH",
      { name: "Danh mục riêng" },
      headers,
    );
    await request(
      "/api/admin/settings",
      "PATCH",
      { shopName: "Shop của tôi", shippingFee: 17000 },
      headers,
    );
    const logo = new FormData();
    logo.append(
      "logo",
      new Blob(
        [
          await sharp({
            create: { width: 32, height: 32, channels: 3, background: "green" },
          })
            .png()
            .toBuffer(),
        ],
        { type: "image/png" },
      ),
      "logo.png",
    );
    assert.equal(
      (
        await fetch(origin + "/api/admin/settings/logo", {
          method: "POST",
          headers,
          body: logo,
        })
      ).status,
      200,
    );
    const productBefore: AdminProduct = await (
      await request(
        "/api/admin/products/" + selected.id,
        "GET",
        undefined,
        headers,
      )
    ).json();
    const consumed = productBefore.variants.find((v) => v.id === inStock.id);
    assert.ok(consumed?.mode === "in-stock");
    assert.equal(consumed.stock, 19);
    const settingsBefore = await (await request("/api/settings")).json();
    const categoriesBefore = await (
      await request("/api/admin/categories", "GET", undefined, headers)
    ).json();
    const logoBefore = Buffer.from(
      await (await request(settingsBefore.logoUrl)).arrayBuffer(),
    );
    const [repeated] = await Promise.all([seed(), seed()]);
    assert.ok(
      !repeated.stdout.includes(password) &&
        !repeated.stderr.includes(password),
    );
    assert.equal((await admin()).total, 10);
    assert.deepEqual(
      await (
        await request(
          "/api/admin/products/" + selected.id,
          "GET",
          undefined,
          headers,
        )
      ).json(),
      productBefore,
    );
    assert.deepEqual(
      await (await request("/api/settings")).json(),
      settingsBefore,
    );
    assert.deepEqual(
      await (
        await request("/api/admin/categories", "GET", undefined, headers)
      ).json(),
      categoriesBefore,
    );
    assert.deepEqual(await readOrder(), orderBefore);
    assert.deepEqual(
      Buffer.from(await (await request(imageUrl)).arrayBuffer()),
      imageBefore,
    );
    assert.deepEqual(
      Buffer.from(await (await request(settingsBefore.logoUrl)).arrayBuffer()),
      logoBefore,
    );
    assert.equal((await login()).status, 200);
    assert.equal(
      (
        await request("/api/admin/session", "GET", undefined, {
          Cookie: cookie,
        })
      ).status,
      200,
    );
  } finally {
    if (server)
      await new Promise<void>((resolve) => server!.close(() => resolve()));
    await client.close();
  }
});
