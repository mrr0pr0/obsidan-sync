import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { ensurePagefindUi } from "./site";

test("stages Pagefind assets in public and replaces stale files", () => {
  const rootDir = mkdtempSync(path.join(os.tmpdir(), "my-quartz-pagefind-"));
  try {
    const source = path.join(rootDir, "dist", "pagefind");
    const target = path.join(rootDir, "public", "pagefind");
    mkdirSync(source, { recursive: true });
    mkdirSync(target, { recursive: true });
    writeFileSync(path.join(source, "pagefind-ui.js"), "ui bundle");
    writeFileSync(path.join(source, "pagefind.js"), "search index");
    writeFileSync(path.join(target, "stale.js"), "stale bundle");

    ensurePagefindUi(rootDir, path.join(rootDir, "dist"));

    assert.equal(readFileSync(path.join(target, "pagefind-ui.js"), "utf8"), "ui bundle");
    assert.equal(readFileSync(path.join(target, "pagefind.js"), "utf8"), "search index");
    assert.equal(existsSync(path.join(target, "stale.js")), false);
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});

test("does not stage Pagefind when its source overlaps public assets", () => {
  const rootDir = mkdtempSync(path.join(os.tmpdir(), "my-quartz-pagefind-"));
  try {
    const target = path.join(rootDir, "public", "pagefind");
    const nestedSource = path.join(target, "pagefind");
    mkdirSync(nestedSource, { recursive: true });
    writeFileSync(path.join(nestedSource, "pagefind-ui.js"), "ui bundle");

    assert.throws(
      () => ensurePagefindUi(rootDir, target),
      /cannot overlap public\/pagefind/
    );
    assert.equal(existsSync(path.join(nestedSource, "pagefind-ui.js")), true);
  } finally {
    rmSync(rootDir, { recursive: true, force: true });
  }
});
