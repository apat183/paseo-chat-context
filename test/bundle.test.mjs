import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import test from "node:test";
import ts from "typescript";

test("a fresh checkout can resolve bundle imports, including type-only imports", () => {
  // Paseo checks type imports even when TypeScript would erase them. Git installs
  // have the host modules, but no development dependencies from this checkout.
  const provided = new Set([
    "@getpaseo/plugin",
    "@getpaseo/plugin/client",
    "@getpaseo/plugin/client/ui",
    "@getpaseo/plugin/server",
    "react",
    "react-native",
    "zod",
  ]);
  const seen = new Set();
  function visit(file) {
    if (seen.has(file.href)) return;
    seen.add(file.href);
    const source = readFileSync(file, "utf8");
    const imports = ts.preProcessFile(source, true, true).importedFiles;
    for (const { fileName } of imports) {
      if (fileName.startsWith(".")) visit(new URL(fileName, file));
      else assert.ok(provided.has(fileName) || isBuiltin(fileName), file.pathname + " imports " + fileName);
    }
  }
  visit(new URL("../index.client.tsx", import.meta.url));
  visit(new URL("../index.server.ts", import.meta.url));
});
