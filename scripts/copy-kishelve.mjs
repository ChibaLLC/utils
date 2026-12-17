import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(new URL("../package.json", import.meta.url)));
const source = resolve(root, "packages/nuxt-shelve/dist");
const packageJsonSrc = resolve(root, "packages/nuxt-shelve/package.json");
const target = resolve(root, "dist/kishelve");
const output = resolve(target, "dist");

if (!existsSync(source)) {
  throw new Error(`Kishelve build output was not found at ${source}`);
}

rmSync(target, { force: true, recursive: true });
mkdirSync(output, { recursive: true });
cpSync(source, output, { recursive: true });
cpSync(packageJsonSrc, join(output, "package.json"));

writeFileSync(
  resolve(output, "runtime/index.js"),
  [
    'export * from "./env.js";',
    'export * from "./client.js";',
    'import * as env from "./env.js";',
    'import * as client from "./client.js";',
    "export default { ...env, ...client };",
    "",
  ].join("\n"),
);

writeFileSync(
  resolve(output, "runtime/index.d.ts"),
  [
    'export * from "./env.js";',
    'export * from "./client.js";',
    'import * as env from "./env.js";',
    'import * as client from "./client.js";',
    "declare const runtime: typeof env & typeof client;",
    "export default runtime;",
    "",
  ].join("\n"),
);
