import { mkdirSync, readlinkSync, symlinkSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const binDir = path.join(rootDir, "node_modules", ".bin");
const commandPath = path.join(binDir, "ob-host");
const target = path.relative(binDir, path.join(rootDir, "bin", "ob-host.js"));

mkdirSync(binDir, { recursive: true });

let existingTarget;
try {
  existingTarget = readlinkSync(commandPath);
} catch (error) {
  if (error?.code !== "ENOENT") throw error;
}

if (existingTarget === undefined) {
  symlinkSync(target, commandPath, "file");
} else if (existingTarget !== target) {
  throw new Error(`Refusing to replace existing CLI link at ${commandPath}.`);
}
