import { execCommand, spawnProcess, terminateProcess } from "@getpaseo/plugin/server";
import { existsSync } from "node:fs";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { agyVersion, generateAntigravity } from "./antigravity.ts";
import { Card } from "../shared/card.ts";
import type { Choice } from "../shared/catalogue.ts";

export function classify(version: string, managed: boolean) {
  return !managed && version.trim() === "2.1.346 (Claude Code)";
}

// Probe installed versions independently. Neither probe starts an inference.
async function verified(id: string) {
  if (process.platform !== "linux") return false;
  const version = async (command: string) =>
    (await execCommand(command, ["--version"], { timeout: 4000, cwd: tmpdir() })).stdout;
  try {
    if (id === "antigravity") return agyVersion(await version("agy"));
    return (
      id === "claude" &&
      classify(
        await version("claude"),
        existsSync("/etc/claude-code/managed-settings.json") ||
          existsSync("/etc/claude-code/managed-settings.d"),
      )
    );
  } catch {
    return false;
  }
}
export async function supported() {
  const ids = ["claude", "antigravity"];
  const available = await Promise.all(ids.map(verified));
  return ids.filter((_, i) => available[i]);
}

export function command(choice: Choice) {
  if (choice.providerId !== "claude" || !/^claude-[a-z0-9-]+(\[1m\])?$/.test(choice.modelId)) {
    throw new Error("unsupported");
  }
  return [
    "-p",
    "--model",
    choice.modelId,
    "--safe-mode",
    "--restricted",
    "--strict-mcp-config",
    "--setting-sources",
    "",
    "--tools",
    "",
    "--permission-mode",
    "dontAsk",
    "--disable-slash-commands",
    "--no-session-persistence",
    "--output-format",
    "stream-json",
    "--verbose",
    "--json-schema",
    JSON.stringify(z.toJSONSchema(Card, { target: "draft-7" })),
  ];
}

const Event = z.object({
  type: z.string(),
  subtype: z.string().optional(),
  model: z.string().optional(),
  tools: z.array(z.string()).optional(),
  mcp_servers: z.array(z.unknown()).optional(),
  message: z
    .object({ content: z.array(z.object({ type: z.string(), name: z.string().optional() })) })
    .optional(),
  is_error: z.boolean().optional(),
  structured_output: z.unknown().optional(),
  modelUsage: z.record(z.string(), z.unknown()).optional(),
});

export function parseRun(lines: unknown[], choice: Choice): Card {
  const events = lines.map((line) => Event.parse(line));
  const start = events.find((e) => e.type === "system" && e.subtype === "init");
  const end = events.find((e) => e.type === "result");
  if (
    !start ||
    start.model !== choice.modelId ||
    start.mcp_servers?.length !== 0 ||
    start.tools?.length !== 1 ||
    start.tools[0] !== "StructuredOutput" ||
    events.some((e) =>
      e.message?.content.some((c) => c.type.endsWith("tool_use") && c.name !== "StructuredOutput"),
    )
  ) {
    throw new Error("restricted");
  }
  if (end?.is_error || end?.subtype !== "success") throw new Error("provider");
  const used = Object.keys(end.modelUsage ?? {});
  if (used.length !== 1 || used[0] !== choice.modelId) throw new Error("wrong-model");
  return Card.parse(end.structured_output);
}

export async function generate(choice: Choice, prompt: string, signal: AbortSignal) {
  if (signal.aborted) throw new Error("cancelled");
  if (!(await verified(choice.providerId))) throw new Error("unsupported");
  const cwd = await mkdtemp(join(tmpdir(), "paseo-context-"));
  try {
    if (signal.aborted) throw new Error("cancelled");
    if (choice.providerId === "antigravity") return await generateAntigravity(choice, prompt, cwd, signal);
    const args = command(choice);
    const lines = await new Promise<unknown[]>((resolve, reject) => {
      const child = spawnProcess("claude", args, { cwd, stdio: "pipe", shell: false });
      const stop = () => {
        void terminateProcess(child, "SIGKILL").catch(() => child.kill("SIGKILL"));
      };
      signal.addEventListener("abort", stop, { once: true });
      let output = "";
      child.stdout.setEncoding("utf8").on("data", (chunk) => {
        if (output.length > 512_000) return;
        output += chunk;
        if (output.length > 512_000) stop();
      });
      child.stderr.resume();
      child.stdin.on("error", stop);
      child.once("error", () => reject(new Error("provider")));
      child.once("close", (code) => {
        signal.removeEventListener("abort", stop);
        if (signal.aborted || code !== 0) return reject(new Error("provider"));
        try {
          resolve(
            output
              .trim()
              .split("\n")
              .map((line) => JSON.parse(line)),
          );
        } catch {
          reject(new Error("invalid"));
        }
      });
      child.stdin.end(prompt);
    });
    if ((await readdir(cwd)).length) throw new Error("restricted");
    return parseRun(lines, choice);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
