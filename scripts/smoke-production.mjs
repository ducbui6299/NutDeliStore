import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import path from "node:path";
import { chromium } from "@playwright/test";
const root = process.cwd();
const children = [];
function launch(args, cwd = root) {
  const child = spawn(process.execPath, args, {
    cwd,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (chunk) => process.stdout.write(chunk));
  child.stderr.on("data", (chunk) => process.stderr.write(chunk));
  children.push(child);
  return child;
}
async function waitFor(url) {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // The child may still be starting; retry until the bounded deadline.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("Production application did not become ready");
}
let browser;
try {
  for (const port of [3000, 4000]) {
    try {
      await fetch("http://127.0.0.1:" + port);
      throw new Error("Production smoke requires free ports3000/4000");
    } catch (error) {
      if (error.message.includes("requires free")) throw error;
    }
  }
  launch(["--env-file=.env", "apps/api/dist/server.js"]);
  await waitFor("http://127.0.0.1:4000/api/health");
  launch(
    [
      path.join(root, "node_modules/next/dist/bin/next"),
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      "3000",
    ],
    path.join(root, "apps/web"),
  );
  await waitFor("http://127.0.0.1:3000");
  const api = await fetch("http://127.0.0.1:4000/api/settings");
  const settings = await api.json();
  assert.equal(api.status, 200);
  assert.equal(typeof settings.shopName, "string");
  browser = await chromium.launch({ channel: "chrome" });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.goto("http://127.0.0.1:3000");
  assert.equal(await page.locator("h1").textContent(), settings.shopName);
  assert.equal(
    await page
      .locator("body")
      .evaluate((element) => getComputedStyle(element).backgroundColor),
    "rgb(250, 247, 239)",
  );
  assert.deepEqual(
    await (await page.request.get("http://127.0.0.1:3000/api/settings")).json(),
    settings,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Production smoke passed: built API + Next SSR, real settings, same-origin proxy, Mantine styles and Chrome hydration.",
  );
} finally {
  await browser?.close();
  for (const child of children.reverse()) {
    child.kill();
    await new Promise((resolve) => {
      if (child.exitCode !== null) return resolve();
      child.once("exit", resolve);
      setTimeout(resolve, 5000);
    });
  }
}
