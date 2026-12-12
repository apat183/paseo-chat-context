import { useState } from "react";
import { useSettings } from "@getpaseo/plugin/client";
import {
  Loading,
  SettingsAction,
  SettingsCard,
  SettingsRow,
  SettingsSection,
  SettingsSelect,
  SettingsSwitch,
} from "@getpaseo/plugin/client/ui";
import { choiceProblem, display, generation, providerProblem, agyModel } from "../shared/settings.ts";
import { useCatalogue } from "./use-catalogue.ts";

type Draft = { providerId: string; modelId: string; automatic: boolean; revision: string };

function options(items: { id: string; label: string }[], selected: string, empty: string) {
  const all = items.map(({ id, label }) => ({
    value: id,
    label: items.some((i) => i.id !== id && i.label === label) ? label + " (" + id + ")" : label,
  }));
  if (selected && !items.some((i) => i.id === selected))
    all.unshift({ value: selected, label: selected + " (unavailable)" });
  return [{ value: "", label: empty }, ...all];
}

export function Settings() {
  const host = useSettings(generation);
  const device = useSettings(display);
  const [draft, setDraft] = useState<Draft>();
  const saved = host.status === "ready" ? host.values : null;
  const current = draft ?? {
    providerId: saved?.choice?.providerId ?? "",
    modelId: saved?.choice?.modelId ?? "",
    automatic: saved?.automatic ?? true,
    revision: host.status === "ready" ? host.revision : "",
  };
  const { list, supported, loading, error, refresh } = useCatalogue(current.providerId);
  if (host.status === "loading" || device.status === "loading") return <Loading />;
  if (host.status !== "ready" || device.status !== "ready") {
    const failed = host.status !== "ready" ? host : device;
    return (
      <SettingsAction
        label="Settings unavailable"
        actionLabel="Reload"
        onPress={() => void failed.reload()}
      />
    );
  }

  const selected = list.find((p) => p.provider === current.providerId);
  const problem = current.providerId ? choiceProblem(current, list, supported) : null;
  const unavailable = current.providerId ? providerProblem(current.providerId, list, supported) : null;
  const pending = !!current.providerId && loading;
  const active = saved?.choice;
  const providerLabel = list.find((p) => p.provider === active?.providerId)?.label ?? active?.providerId;
  const dirty =
    !!draft &&
    (current.providerId !== (active?.providerId ?? "") ||
      current.modelId !== (active?.modelId ?? "") ||
      current.automatic !== saved?.automatic);
  const conflict = current.revision !== host.revision;
  const edit = (patch: Partial<Draft>) => setDraft({ ...current, ...patch });
  const save = async () => {
    if (host.saving || conflict || pending || !dirty || problem) return;
    const { providerId, modelId, automatic } = current;
    const choice = providerId ? { providerId, modelId } : null;
    if (await host.save({ choice, automatic }, current.revision)) setDraft(undefined);
  };
  const change = (patch: Partial<typeof device.values>) =>
    void device.save({ ...device.values, ...patch }, device.revision);

  return (
    <>
      <SettingsSection title="Summaries on this host">
        <SettingsCard>
          <SettingsSelect
            label="Default provider"
            value={current.providerId}
            options={options(
              list.map((p) => ({
                id: p.provider,
                label:
                  providerProblem(p.provider, list, supported) && p.status !== "loading"
                    ? p.label + " (unavailable)"
                    : p.label,
              })),
              current.providerId,
              "None",
            )}
            onValueChange={(providerId) =>
              edit({ providerId, modelId: providerId === active?.providerId ? active.modelId : "" })
            }
            disabled={host.saving}
          />
          {!!current.providerId && (
            <SettingsSelect
              label="Default model"
              value={current.modelId}
              options={options(
                (selected?.models ?? []).filter(
                  (m) => current.providerId !== "antigravity" || agyModel(m.id),
                ),
                current.modelId,
                "Choose a model",
              )}
              hint={
                loading
                  ? "Loading…"
                  : (problem ??
                    (current.providerId === "antigravity"
                      ? "Direct models use Low effort. Antigravity saves session history."
                      : current.modelId))
              }
              onValueChange={(modelId) => edit({ modelId })}
              disabled={host.saving || !!unavailable}
            />
          )}
          <SettingsSwitch
            label="Automatic updates"
            hint="During long turns, check at 1, 5, 10, 20 and 30 minutes, then every 30 minutes. Skip unchanged text. Update again 10 seconds after completion. Turn off for manual refresh only."
            value={current.automatic}
            onValueChange={(automatic) => edit({ automatic })}
            disabled={host.saving}
          />
          <SettingsRow
            label="Before you save"
            hint="The selected provider receives the opening request, recent messages, visible assistant progress and the prior summary from eligible chats on this host, including chats with other providers. This uses the host CLI login and quota. Antigravity keeps local session history. Providers may also retain text. Select None and save to stop generation."
          />
          <SettingsAction
            label={active ? "Saved · " + providerLabel + " · " + active.modelId : "Generation off"}
            actionLabel={host.saving ? "Saving…" : dirty ? "Save" : active ? "Saved" : "Save"}
            disabled={!dirty || conflict || host.saving || pending || !!problem}
            error={
              conflict
                ? "Settings changed on another device. Reload to discard this draft."
                : (host.saveError ??
                  (dirty && !pending && problem ? problem + " Your saved setting is unchanged." : undefined))
            }
            onPress={() => void save()}
          />
          {dirty && !conflict && !host.saveError && (
            <SettingsAction
              label="Unsaved changes"
              actionLabel="Discard"
              onPress={() => setDraft(undefined)}
              disabled={host.saving}
            />
          )}
          {(conflict || host.saveError) && (
            <SettingsAction
              label="Saved choice"
              actionLabel="Reload"
              onPress={() => {
                setDraft(undefined);
                void host.reload();
              }}
            />
          )}
          <SettingsAction
            label={
              loading ? "Checking providers…" : list.length ? "Available providers" : "No enabled providers"
            }
            actionLabel="Refresh"
            onPress={refresh}
            disabled={loading}
            error={error}
          />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="On this device">
        <SettingsCard>
          <SettingsSelect
            label="Open Context in"
            value={device.values.openIn}
            options={[
              { value: "dialog", label: "Dialog" },
              { value: "explorer", label: "Right sidebar" },
              { value: "tab", label: "Main tab" },
              { value: "popover", label: "Popover" },
            ]}
            hint="The sidebar follows the focused chat. On compact screens it opens as a sheet."
            disabled={device.saving}
            onValueChange={(openIn) => change({ openIn })}
          />
          <SettingsSwitch
            label="Inline summary"
            hint="A collapsible card at the end of each chat."
            value={device.values.inline}
            disabled={device.saving}
            onValueChange={(inline) => change({ inline })}
          />
          <SettingsSwitch
            label="Hover preview"
            hint="Show the goal and next action on desktop."
            value={device.values.hover}
            disabled={device.saving}
            error={device.saveError}
            onValueChange={(hover) => change({ hover })}
          />
        </SettingsCard>
      </SettingsSection>
    </>
  );
}
