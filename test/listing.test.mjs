import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url));
const manifest = JSON.parse(read("paseo-plugin.json"));
const pkg = JSON.parse(read("package.json"));

test("the Git listing includes both entry points, an overview and local PNG artwork", () => {
  assert.equal(pkg.name, "paseo-" + manifest.id);
  assert.equal(manifest.description, pkg.description);
  assert.ok(manifest.requirements.paseo);
  for (const path of ["index.server.ts", "index.client.tsx", "README.md", "PRIVACY.md", "LICENSE"]) {
    assert.ok(read(path).length > 0, path);
  }
  const overview = read("OVERVIEW.md").toString().trim();
  assert.ok(overview.length > 0);
  assert.doesNotMatch(overview, /paseo plugin add|npm i(?:nstall)?\b/i);
  assert.ok(manifest.media.length > 0);
  for (const path of [manifest.icon, ...manifest.media]) {
    assert.match(path, /^assets\/[a-z0-9-]+\.png$/);
    const png = read(path);
    assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", path);
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    assert.ok(width > 0 && height > 0, path);
    if (path === manifest.icon) assert.equal(width, height, path);
  }
});
