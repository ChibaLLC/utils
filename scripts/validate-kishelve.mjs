import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(new URL("../package.json", import.meta.url)));

assertFile("dist/kishelve/dist/module.mjs");
assertFile("dist/kishelve/dist/types.d.mts");
assertFile("dist/kishelve/dist/runtime/types.js");
assertFile("dist/kishelve/dist/runtime/types.d.ts");
assertFile("dist/kishelve/dist/runtime/index.js");
assertFile("dist/kishelve/dist/runtime/index.d.ts");
assertFile("dist/kishelve/dist/package.json");

const runtimeTypes = readFileSync(resolve(root, "dist/kishelve/dist/runtime/types.d.ts"), "utf8");
for (const name of ["KishelveConfig", "KishelveCredentials", "KishelveVars"]) {
  assert(runtimeTypes.includes(name), `Missing auto-imported type ${name}`);
}

const mod = await import("@chiballc/utils/kishelve");
assertType(mod.default, "function", "@chiballc/utils/kishelve default export");

const runtime = await import("@chiballc/utils/kishelve/runtime");
assertType(runtime.getSecrets, "function", "@chiballc/utils/kishelve/runtime getSecrets");
assertType(runtime.getShelveVariables, "function", "@chiballc/utils/kishelve/runtime getShelveVariables");
assertType(runtime.splitPublicPrivateVars, "function", "@chiballc/utils/kishelve/runtime splitPublicPrivateVars");
assertType(runtime.reconcileConfig, "function", "@chiballc/utils/kishelve/runtime reconcileConfig");

console.log("ok - kishelve build & exports validated");

function assertFile(path) {
  assert(existsSync(resolve(root, path)), `Missing ${path}`);
}
function assertType(value, expected, label) {
  assert(typeof value === expected, `${label} should be a ${expected}`);
}
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
