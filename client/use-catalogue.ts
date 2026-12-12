import { useEffect, useRef, useState } from "react";
import { usePaseo, useRpc } from "@getpaseo/plugin/client";
import { compatibility } from "../shared/rpc.ts";
import { discover, readyCatalogue, type Catalogue } from "../shared/catalogue.ts";

export function useCatalogue(provider?: string) {
  const api = usePaseo();
  const check = useRpc(compatibility);
  const [state, setState] = useState<{
    list: Catalogue;
    supported: string[];
    error?: string;
    loading: boolean;
  }>({ list: [], supported: [], loading: true });
  const [refresh, setRefresh] = useState(0);
  const refreshed = useRef(0);
  useEffect(() => {
    let version = 0;
    let live = true;
    const load = async (force = false) => {
      const current = ++version;
      setState((old) => ({ ...old, loading: true, error: undefined }));
      try {
        const [list, { supported }] = await Promise.all([discover(api, provider, force), check({})]);
        if (live && version === current) {
          setState({ list, supported, loading: false });
          if (list.some((entry) => entry.status === "loading")) {
            const updated = await readyCatalogue(list, async () => {
              await api.providers.waitForReady({ timeoutMs: 8000 });
              return live && version === current ? discover(api, provider) : list;
            });
            if (live && version === current) setState({ list: updated, supported, loading: false });
          }
        }
      } catch {
        if (live && version === current)
          setState({ list: [], supported: [], error: "Could not load providers.", loading: false });
      }
    };
    const stop = api.providers.subscribe(() => void load());
    void load(refresh > refreshed.current);
    refreshed.current = refresh;
    return () => {
      live = false;
      stop();
    };
  }, [api, check, provider, refresh]);
  return { ...state, refresh: () => setRefresh((n) => n + 1) };
}
