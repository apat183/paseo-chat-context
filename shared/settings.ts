import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
import { findChoice, type Catalogue, type Choice } from "./catalogue.ts";

export const generation = defineSettings({
  id: "generation",
  scope: "host",
  version: 1,
  schema: z.object({
    choice: z
      .strictObject({ providerId: z.string().min(1), modelId: z.string().min(1) })
      .nullable()
      .default(null),
    automatic: z.boolean().default(true),
  }),
});
const openIn = z.enum(["dialog", "explorer", "tab", "popover"]);
export const display = defineSettings({
  id: "display",
  scope: "device",
  version: 1,
  schema: z.object({
    hover: z.boolean().default(true),
    inline: z.boolean().default(false),
    openIn: openIn.default("dialog"),
  }),
});
export function targetView(view: z.infer<typeof openIn>, compact: boolean) {
  return compact && view === "explorer" ? "dialog" : view;
}

// Paseo exposes model families. The agy CLI includes effort in the model ID.
export function agyModel(id: string) {
  return /^(gemini-4-(neon|carbon|hydrogen)|claude-(opus|sonnet)-5-5)$/.test(id) ? id + "-low" : null;
}
export function providerProblem(id: string, list: Catalogue, supported: string[]) {
  const provider = list.find((p) => p.provider === id);
  if (!provider) return "This provider is disabled or missing.";
  if (provider.status === "loading") return "Loading models…";
  if (provider.status !== "ready") return "Paseo reports this provider is unavailable.";
  if (id === "codex") return "Codex still allows tools in read-only mode. Choose a different provider.";
  if (id === "antigravity" && provider.source === "custom") {
    if (!supported.includes(id)) return "Requires Antigravity CLI 1.5.30 on Linux.";
  } else if (id === "claude" && provider.source === "builtin") {
    if (!supported.includes(id))
      return "Requires Claude Code 2.1.346 on Linux with restricted mode available.";
  } else return "Restricted generation has not been verified for this provider.";
  if (!provider.models.length) return "No selectable models. Check visibility in Paseo and refresh.";
  return null;
}
export function choiceProblem(choice: Choice, list: Catalogue, supported: string[]) {
  const problem = providerProblem(choice.providerId, list, supported);
  if (problem) return problem;
  if (!choice.modelId) return "Choose a model.";
  if (!findChoice(list, choice)) return "This model is unavailable. Select another model.";
  if (choice.providerId === "antigravity")
    return agyModel(choice.modelId) ? null : "Choose a direct model. Orchestrators can delegate work.";
  if (!/^claude-[a-z0-9-]+(\[1m\])?$/.test(choice.modelId)) return "Choose an explicit Claude model ID.";
  return null;
}
