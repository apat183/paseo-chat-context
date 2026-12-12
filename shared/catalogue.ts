type Model = { id: string; label: string; isSelectable?: boolean };
type Entry = {
  provider: string;
  source?: string;
  label?: string;
  enabled?: boolean;
  status: string;
  models?: Model[];
  shownModels?: string[];
};

// Shared by the client and server bundles. Only the provider reader is needed here.
type ProviderReader = {
  providers: {
    refresh(): Promise<unknown>;
    snapshot(): Promise<{ entries: Entry[] }>;
    listModels(provider: string): Promise<{ models?: Model[]; error?: unknown }>;
  };
};

export function catalogue(entries: Entry[]) {
  return entries
    .filter((p) => p.enabled !== false)
    .map((p) => ({
      provider: p.provider,
      source: p.source,
      label: p.label || p.provider,
      status: p.status,
      models:
        p.status !== "ready"
          ? []
          : (p.models ?? [])
              .filter(
                (m) => m.isSelectable !== false && (!p.shownModels?.length || p.shownModels.includes(m.id)),
              )
              .map(({ id, label }) => ({ id, label })),
    }));
}

export type Catalogue = ReturnType<typeof catalogue>;
export type Choice = { providerId: string; modelId: string };

// A provider that cannot finish discovery must not disable the other choices.
export async function readyCatalogue(initial: Catalogue, wait: () => Promise<Catalogue>) {
  const entries = await wait().catch(() => initial);
  return entries.map((entry) => (entry.status === "loading" ? { ...entry, status: "unavailable" } : entry));
}

export function findChoice(list: Catalogue, choice: Choice) {
  return list.find((p) => p.provider === choice.providerId)?.models.find((m) => m.id === choice.modelId);
}

export async function discover(api: ProviderReader, providerId?: string, refresh = false) {
  if (refresh) await api.providers.refresh();
  const { entries } = await api.providers.snapshot();
  const selected = entries.find((p) => p.enabled !== false && p.provider === providerId);
  if (selected?.status === "ready" && !selected.models?.length) {
    const result = await api.providers.listModels(selected.provider).catch(() => null);
    const update = !result || result.error ? { status: "unavailable" } : { models: result.models };
    return catalogue(entries.map((e) => (e === selected ? { ...e, ...update } : e)));
  }
  return catalogue(entries);
}
