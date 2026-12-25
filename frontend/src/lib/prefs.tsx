import { useQuery } from "@tanstack/react-query";
import { createContext, useContext, useState, type ReactNode } from "react";
import { api } from "./api";

export const RANGES = [[1, "Last 1 hour"], [24, "Last 24 hours"], [168, "Last 7 days"], [720, "Last 30 days"], [2160, "Last 90 days"]] as const;
export const REFRESH = [[0, "Off"], [10, "10 s"], [30, "30 s"], [60, "1 min"]] as const;

interface Prefs { user: string; hours: number; setHours: (n: number) => void; refresh: number; setRefresh: (n: number) => void }
const Context = createContext<Prefs | null>(null);

function useStored(key: string, fallback: number) {
  const [value, setValue] = useState(() => Number(localStorage.getItem(key) ?? fallback));
  return [value, (next: number) => { localStorage.setItem(key, String(next)); setValue(next); }] as const;
}

export function PrefsProvider({ user, children }: { user: string; children: ReactNode }) {
  const [hours, setHours] = useStored("fw.hours", 24);
  const [refresh, setRefresh] = useStored("fw.refresh", 30);
  return <Context.Provider value={{ user, hours, setHours, refresh, setRefresh }}>{children}</Context.Provider>;
}

export const usePrefs = () => useContext(Context)!;

/** A GET request that follows the console's auto-refresh setting. */
export function useLive<T>(path: string) {
  const { refresh } = usePrefs();
  return useQuery({ queryKey: [path], queryFn: () => api<T>(path), refetchInterval: refresh ? refresh * 1000 : false });
}
