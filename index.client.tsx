import type { PluginClientContext } from "@getpaseo/plugin/client";
import { createViews } from "./client/views.tsx";
import { Settings } from "./client/settings.tsx";
import { createPill } from "./client/pill.tsx";

export default function contribute(client: PluginClientContext) {
  const settings = () => client.openSettings("context");
  const { Footer, Explorer, ChatTab } = createViews(settings);
  const stops = [
    client.addAgentPanel({
      id: "chat",
      title: "Chat context",
      icon: "NotebookText",
      locations: ["workspace"],
      Component: ChatTab,
    }),
    client.addWorkspacePanel({
      id: "context",
      title: "Chat context",
      icon: "NotebookText",
      locations: ["explorer"],
      Component: Explorer,
    }),
    client.addChatFooterItem({ id: "summary", Component: Footer }),
    client.addSettingsScreen({
      id: "context",
      title: "Chat Context",
      icon: "NotebookText",
      Component: Settings,
    }),
    client.addComposerPillItem({ id: "context", title: "Chat context", Component: createPill(settings) }),
  ];
  return () => stops.forEach((stop) => stop());
}
