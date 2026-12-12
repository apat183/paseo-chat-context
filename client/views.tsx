import type {
  PluginAgentPanelProps,
  PluginChatFooterItemProps,
  PluginWorkspacePanelProps,
} from "@getpaseo/plugin/client";
import { useAgent, useSettings, useWorkspaceLayout } from "@getpaseo/plugin/client";
import { Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { display } from "../shared/settings.ts";
import { ContextCard } from "./card.tsx";
import { collapsedLine, focusedChat } from "./focus.ts";
import { useContextCard } from "./use-context.ts";

function Inline({ agentId, theme, settings }: PluginChatFooterItemProps & { settings(): void }) {
  const [expanded, setExpanded] = useState(false);
  const { saved, time, label } = useContextCard(agentId);
  const c = theme.colors;
  return (
    <View
      style={{
        borderWidth: 1,
        borderColor: c.border,
        borderRadius: 12,
        marginVertical: 8,
        backgroundColor: c.surface1,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Chat context"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        style={{ padding: 12, flexDirection: "row", alignItems: "center", gap: 8 }}
      >
        <Icon name="NotebookText" size={15} color={c.foregroundMuted} />
        <Text
          numberOfLines={2}
          style={{ flex: 1, color: c.foreground, fontSize: theme.fontSize?.base ?? 14 }}
        >
          {expanded ? "Chat context" : saved ? collapsedLine(saved.card) : label}
        </Text>
        {!!time && (
          <Text style={{ color: c.foregroundMuted, fontSize: theme.fontSize?.sm ?? 12 }}>{time}</Text>
        )}
        <Icon name={expanded ? "ChevronUp" : "ChevronDown"} size={15} color={c.foregroundMuted} />
      </Pressable>
      {expanded && <ContextCard agentId={agentId} theme={theme} settings={settings} inline />}
    </View>
  );
}

export function createViews(settings: () => void) {
  function Footer(props: PluginChatFooterItemProps) {
    const device = useSettings(display);
    if (device.status !== "ready" || !device.values.inline) return null;
    return <Inline key={props.host.id + props.agentId} {...props} settings={settings} />;
  }
  function Explorer({ workspaceId, theme, host }: PluginWorkspacePanelProps) {
    const agentId = useWorkspaceLayout(workspaceId, focusedChat);
    return agentId ? (
      <ScrollView key={host.id + agentId}>
        <ContextCard agentId={agentId} theme={theme} settings={settings} />
      </ScrollView>
    ) : (
      <Text
        style={{ padding: 16, color: theme.colors.foregroundMuted, fontSize: theme.fontSize?.base ?? 14 }}
      >
        Select a chat
      </Text>
    );
  }
  function ChatTab({ params, theme, host, tab }: PluginAgentPanelProps) {
    const { agentId } = params;
    const title = useAgent(agentId, (agent) => agent.title);
    const { setTitle } = tab;
    useEffect(() => setTitle(title ? "Context · " + title : "Chat context"), [setTitle, title]);
    return (
      <ScrollView key={host.id + agentId}>
        <View style={{ width: "100%", maxWidth: 720, alignSelf: "center" }}>
          <ContextCard agentId={agentId} theme={theme} settings={settings} />
        </View>
      </ScrollView>
    );
  }
  return { Footer, Explorer, ChatTab };
}
