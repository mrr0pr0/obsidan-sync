import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { loadConfig } from "../../engine/config";
import { commandInit } from "./init";

function createProject(): { rootDir: string; vaultDir: string } {
  const rootDir = mkdtempSync(path.join(os.tmpdir(), "ob-host-init-"));
  const vaultDir = path.join(rootDir, "vault");
  mkdirSync(vaultDir);
  writeFileSync(path.join(rootDir, "package.json"), "{}");
  return { rootDir, vaultDir };
}

test("updates an existing JSON config without dropping supported settings", async () => {
  const { rootDir, vaultDir } = createProject();
  const previousCwd = process.cwd();
  const configPath = path.join(rootDir, "config", "my-quartz.json");
  mkdirSync(path.dirname(configPath));
  writeFileSync(configPath, JSON.stringify({
    vault: vaultDir,
    output: "./dist",
    site: { title: "Old name", description: "Existing description", url: "https://example.test" },
    sync: { debounce: 5000 },
    exclude: ["private/**"],
    features: { search: false, graph: true, backlinks: false, tags: true, darkMode: false },
  }));

  try {
    process.chdir(rootDir);
    await commandInit([
      "--vault", vaultDir,
      "--title", "New name",
      "--description", "Existing description",
      "--output", "./dist",
      "--yes",
    ]);
    const saved = JSON.parse(readFileSync(configPath, "utf8"));
    assert.equal(saved.site.title, "New name");
    assert.equal(saved.site.description, "Existing description");
    assert.equal(saved.site.url, "https://example.test");
    assert.equal(saved.sync.debounce, 5000);
    assert.deepEqual(saved.exclude, ["private/**"]);
    assert.deepEqual(saved.features, {
      search: false, graph: true, backlinks: false, tags: true, darkMode: false,
    });
    assert.equal(saved.vault, vaultDir);
  } finally {
    process.chdir(previousCwd);
    rmSync(rootDir, { recursive: true, force: true });
  }
});

test("rejects a project source folder as website output", async () => {
  const { rootDir, vaultDir } = createProject();
  const previousCwd = process.cwd();
  try {
    process.chdir(rootDir);
    await assert.rejects(
      commandInit([
        "--vault", vaultDir,
        "--title", "Test site",
        "--description", "A test site",
        "--output", "./src",
        "--yes",
      ]),
      /belongs to the project/
    );
    assert.equal(existsSync(path.join(rootDir, "config", "my-quartz.ts")), false);
  } finally {
    process.chdir(previousCwd);
    rmSync(rootDir, { recursive: true, force: true });
  }
});

test("normalizes pasted shell-escaped spaces and loads legacy escaped paths", async () => {
  const rootDir = mkdtempSync(path.join(os.tmpdir(), "ob-host-init-"));
  const vaultDir = path.join(rootDir, "Test items", "Test vault");
  const previousCwd = process.cwd();
  mkdirSync(vaultDir, { recursive: true });
  writeFileSync(path.join(rootDir, "package.json"), "{}");

  try {
    process.chdir(rootDir);
    await commandInit([
      "--vault", vaultDir.replace(/ /g, "\\ "),
      "--title", "Test site",
      "--description", "A test site",
      "--output", "./dist",
      "--yes",
    ]);
    const config = await loadConfig(rootDir);
    assert.equal(config.vaultDir, vaultDir);
    assert.equal(readFileSync(config.configPath, "utf8").includes("\\ "), false);

    writeFileSync(config.configPath, `export default ${JSON.stringify({
      vault: vaultDir.replace(/ /g, "\\ "),
      output: "./dist",
      site: { title: "Legacy escaped path" },
    })};`);
    const legacyConfig = await loadConfig(rootDir);
    assert.equal(legacyConfig.vaultDir, vaultDir);
  } finally {
    process.chdir(previousCwd);
    rmSync(rootDir, { recursive: true, force: true });
  }
});
