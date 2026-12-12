import { useState } from "react";
import {
  useSettings,
  useWorkspaceLayout,
  type PluginComposerPillItemProps,
  type PluginComposerPillPopoverProps,
} from "@getpaseo/plugin/client";
import { ComposerPill, Modal, ScrollView } from "@getpaseo/plugin/client/ui";
import { display, targetView } from "../shared/settings.ts";
import { ContextCard } from "./card.tsx";
import { preview } from "./presentation.ts";
import { useContextCard } from "./use-context.ts";

function useNavigation(workspaceId: string) {
  const layout = useWorkspaceLayout(workspaceId);
  return {
    sidebar() {
      layout.open({ panelId: "context" }, { placement: { type: "explorer" } });
      layout.explorer.show();
    },
    tab(agentId: string) {
      layout.open({ panelId: "chat", params: { agentId } }, { placement: { type: "focused" } });
    },
  };
}

export function createPill(openSettings: () => void) {
  function Popup({ agentId, workspaceId, theme, close, host, layout }: PluginComposerPillPopoverProps) {
    const nav = useNavigation(workspaceId);
    return (
      <ScrollView>
        <ContextCard
          key={host.id + agentId}
          theme={theme}
          agentId={agentId}
          sheet={layout.compact}
          settings={() => {
            close();
            openSettings();
          }}
          explorer={
            layout.compact
              ? undefined
              : () => {
                  close();
                  nav.sidebar();
                }
          }
        />
      </ScrollView>
    );
  }
  function Pill({ agentId, workspaceId, layout, openPopover, theme, host }: PluginComposerPillItemProps) {
    const device = useSettings(display);
    const nav = useNavigation(workspaceId);
    const { saved, time } = useContextCard(agentId);
    const [dialog, setDialog] = useState<string | null>(null);
    const key = host.id + "/" + agentId;
    const view = device.status === "ready" ? targetView(device.values.openIn, layout.compact) : "dialog";
    function open() {
      switch (view) {
        case "dialog":
          return setDialog(key);
        case "explorer":
          return nav.sidebar();
        case "tab":
          return nav.tab(agentId);
        case "popover":
          return openPopover(Popup);
      }
    }
    return (
      <>
        <ComposerPill
          icon="NotebookText"
          label={time ? "Context · " + time : "Context"}
          title={preview(saved?.card, device.status === "ready" && device.values.hover)}
          onPress={open}
        />
        {dialog === key && (
          <Modal
            title="Chat context"
            open
            onOpenChange={(show) => {
              if (!show) setDialog(null);
            }}
          >
            <Modal.Content contentContainerStyle={{ padding: 0 }}>
              <ContextCard
                sheet
                agentId={agentId}
                theme={theme}
                settings={() => {
                  setDialog(null);
                  openSettings();
                }}
                explorer={
                  layout.compact
                    ? undefined
                    : () => {
                        setDialog(null);
                        nav.sidebar();
                      }
                }
              />
            </Modal.Content>
          </Modal>
        )}
      </>
    );
  }
  return Pill;
}
