import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL("../", import.meta.url));
const compiler = join(dirname(require.resolve("typescript/package.json")), "lib/tsc.js");

test("local compiler preserves snapshot attribution types through external paths with spaces", () => {
  const directory = mkdtempSync(join(tmpdir(), "context compiler contract "));
  try {
    const fixture = join(directory, "snapshot contract.mts");
    const config = join(directory, "tsconfig.json");
    writeFileSync(config, JSON.stringify({
      extends: resolve(root, "tsconfig.json"),
      compilerOptions: { typeRoots: [resolve(root, "node_modules/@types")] },
      files: [fixture],
      include: [],
    }));
    const compile = () => spawnSync(process.execPath, [compiler, "--project", config, "--pretty", "false"], {
      cwd: root,
      encoding: "utf8",
      timeout: 30_000,
      env: process.env,
    });
    const source = (status: string) => `import type { Section, Snapshot } from ${JSON.stringify(resolve(root, "src/snapshots.ts"))};
const section: Section = { id: "reference", title: "Reference", source: "fixture", text: "", raw: null, status: ${JSON.stringify(status)} };
const snapshot: Snapshot = { kind: "preview", title: "Preview", description: "", sections: [section] };
void snapshot;\n`;
    writeFileSync(fixture, source("reference"));
    const valid = compile();
    assert.ifError(valid.error);
    assert.equal(valid.status, 0, valid.stdout + valid.stderr);
    writeFileSync(fixture, source("silently-counted-as-included"));
    const invalid = compile();
    assert.ifError(invalid.error);
    assert.equal(invalid.status, 2, invalid.stdout + invalid.stderr);
    assert.match(invalid.stdout + invalid.stderr, /TS2322/);
    assert.match(invalid.stdout + invalid.stderr, /silently-counted-as-included/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
