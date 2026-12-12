import { useRef, useState } from "react";
import { useRpc } from "@getpaseo/plugin/client";
import { regenerate } from "../shared/rpc.ts";
import { manualRequest } from "./actions.ts";
import type { PluginTheme } from "@getpaseo/plugin";
import { Text, View, Pressable } from "react-native";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useContextCard } from "./use-context.ts";

export function Button({ theme, label, onPress }: { theme: PluginTheme; label: string; onPress(): void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        paddingVertical: 9,
        paddingHorizontal: 12,
        borderRadius: 9,
        backgroundColor: theme.colors.surface2,
      }}
    >
      <Text style={{ color: theme.colors.foreground, fontSize: theme.fontSize?.sm ?? 12, fontWeight: "600" }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function ContextCard({
  agentId,
  theme,
  settings,
  explorer,
  inline,
  sheet,
}: {
  agentId: string;
  theme: PluginTheme;
  settings(): void;
  explorer?: () => void;
  inline?: boolean;
  sheet?: boolean;
}) {
  const { saved, label, time, action, busy } = useContextCard(agentId);
  const request = useRpc(regenerate);
  const pending = useRef(false);
  const [requestError, setError] = useState(false);
  async function refresh() {
    const input = manualRequest(agentId, saved, pending.current || busy);
    if (!input) return;
    pending.current = true;
    setError(false);
    try {
      setError((await request(input)) === "unavailable");
    } catch {
      setError(true);
    } finally {
      pending.current = false;
    }
  }
  const c = theme.colors;
  const muted = { color: c.foregroundMuted, fontSize: theme.fontSize?.sm ?? 12 };
  const body = { fontSize: theme.fontSize?.base ?? 14, color: c.foreground };
  const card = saved?.card;
  const sections = card
    ? [
        { title: "Current focus", items: card.focus ? [card.focus] : [], icon: "Focus" },
        { title: "Recent progress", items: card.progress, icon: "Check" },
        { title: "Decisions", items: card.decisions, icon: "Bookmark" },
        { title: "Still open", items: card.open, icon: "Circle" },
      ]
    : [];
  return (
    <View style={{ padding: 16, gap: 14 }}>
      {!inline && !sheet && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
          <Icon name="NotebookText" size={16} color={c.foregroundMuted} />
          <Text style={{ ...muted, fontWeight: "600", flex: 1 }}>Chat context</Text>
          {!!time && <Text style={muted}>{time === "now" ? "Just now" : time + " ago"}</Text>}
        </View>
      )}
      {!!label && <Text style={muted}>{label}</Text>}
      {saved?.partial && <Text style={{ ...muted, color: c.statusWarning }}>Partial history</Text>}
      {card && (
        <View style={{ gap: 5 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text style={{ ...muted, flex: 1, fontWeight: "600" }}>
              {card.originalObjective ? "Original objective" : "Current goal"}
            </Text>
            {sheet && !!time && <Text style={muted}>{time === "now" ? "Just now" : time + " ago"}</Text>}
          </View>
          <Text style={{ ...body, fontSize: theme.fontSize?.lg ?? 16, fontWeight: "600" }}>
            {card.originalObjective ?? card.goal}
          </Text>
        </View>
      )}
      {!!card?.originalObjective && card.goal !== card.originalObjective && (
        <View style={{ gap: 5 }}>
          <Text style={{ ...muted, fontWeight: "600" }}>Current goal</Text>
          <Text style={body}>{card.goal}</Text>
        </View>
      )}
      {sections
        .filter((s) => s.items.length)
        .map((s) => (
          <View key={s.title} style={{ gap: 6 }}>
            <Text style={{ ...muted, fontWeight: "600" }}>{s.title}</Text>
            {s.items.map((line, i) => (
              <View key={i} style={{ flexDirection: "row", gap: 7 }}>
                <View style={{ paddingTop: 3 }}>
                  <Icon
                    name={s.icon}
                    size={13}
                    color={s.icon === "Check" ? c.statusSuccess : c.foregroundMuted}
                  />
                </View>
                <Text style={{ ...body, flex: 1 }}>{line}</Text>
              </View>
            ))}
          </View>
        ))}
      {saved && (
        <Text style={muted}>
          {saved.providerId} / {saved.modelId}
        </Text>
      )}
      {requestError && (
        <Text style={{ ...muted, color: c.statusDanger }}>
          Could not start. Check Settings and try again.
        </Text>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {!!action && (
          <Button theme={theme} label={action} onPress={action === "Choose a model" ? settings : refresh} />
        )}
        {explorer && <Button theme={theme} label="Open in Explorer" onPress={explorer} />}
        {(requestError || action === "Retry") && <Button theme={theme} label="Settings" onPress={settings} />}
      </View>
    </View>
  );
}
