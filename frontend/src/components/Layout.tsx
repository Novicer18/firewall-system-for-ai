import { useQueryClient } from "@tanstack/react-query";
import { Activity, AlertTriangle, BarChart3, Ban, FileClock, ListChecks, LogOut, RefreshCw, Settings, ShieldCheck, Siren } from "lucide-react";
import type { ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { api } from "@/lib/api";
import { RANGES, REFRESH, useLive, usePrefs } from "@/lib/prefs";
import type { Status } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { Select } from "./ui/input";

const NAV = [
  { group: "Monitor", items: [["/", "Overview", Activity], ["/events", "Events", Siren], ["/analytics", "Analytics", BarChart3]] },
  { group: "Respond", items: [["/rules", "Detection rules", ListChecks], ["/blocklist", "IP blocklist", Ban]] },
  { group: "Administer", items: [["/audit", "Audit log", FileClock], ["/settings", "Settings", Settings]] },
] as const;

function Health({ label, state, value }: { label: string; state: "ok" | "warn" | "crit"; value: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <i className={cn("size-2 rounded-full", state === "ok" ? "bg-ok" : state === "warn" ? "bg-warn" : "bg-crit")} />
      <span className="text-muted">{label}</span>
      <b className="font-semibold">{value}</b>
    </span>
  );
}

function StatusBar({ status }: { status?: Status }) {
  if (!status) return <span className="text-muted">Checking status…</span>;
  const layers = status.active_layers.length;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
      <Health label="Gateway" state={status.gateway ? "ok" : "crit"} value={status.gateway ? "Online" : "Offline"} />
      <Health label="Database" state={status.database ? "ok" : "crit"} value={status.database ? "Connected" : "Down"} />
      <Health label="Layers" state={!status.firewall_enabled ? "crit" : layers === 4 ? "ok" : "warn"}
        value={!status.gateway ? "Unknown" : status.firewall_enabled ? `${layers}/4 active` : "Bypassed"} />
      <Health label="Layer 1 rules" state={status.rules_loaded ? "ok" : "warn"} value={String(status.rules_loaded ?? "—")} />
      <Health label="Policy" state={status.fail_open ? "warn" : "ok"} value={status.fail_open ? "Fail-open" : "Fail-closed"} />
    </div>
  );
}

export default function Layout({ children }: { children: ReactNode }) {
  const { user, hours, setHours, refresh, setRefresh } = usePrefs();
  const queries = useQueryClient();
  const { pathname } = useLocation();
  const { data: status } = useLive<Status>("/status");
  const timed = ["/", "/events", "/analytics"].includes(pathname);

  const signOut = async () => {
    await api("/logout", { method: "POST" }).catch(() => undefined);
    queries.resetQueries();
  };

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="shrink-0 border-line bg-panel md:sticky md:top-0 md:flex md:h-screen md:w-52 md:flex-col md:border-r">
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <ShieldCheck className="size-5 text-accent" />
          <div className="leading-tight">
            <div className="text-[13px] font-bold">Prompt Firewall</div>
            <div className="text-[11px] text-muted">Security console</div>
          </div>
        </div>
        <nav aria-label="Console" className="flex gap-1 overflow-x-auto p-2 md:block md:flex-1 md:space-y-3">
          {NAV.map(({ group, items }) => (
            <div key={group} className="flex gap-1 md:block md:space-y-0.5">
              <div className="hidden px-2 pb-1 text-[10px] font-semibold uppercase tracking-widest text-muted/70 md:block">{group}</div>
              {items.map(([to, label, Icon]) => (
                <NavLink key={to} to={to} end={to === "/"}
                  className={({ isActive }) => cn("flex items-center gap-2 rounded-md px-2 py-1.5 whitespace-nowrap", isActive ? "bg-accent/15 text-accent" : "text-muted hover:bg-raised hover:text-fg")}>
                  <Icon className="size-4" />{label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="hidden items-center justify-between border-t border-line px-3 py-2 md:flex">
          <span className="truncate" title={user}>{user}</span>
          <Button variant="ghost" size="icon" onClick={signOut} aria-label="Sign out" title="Sign out"><LogOut /></Button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2 border-b border-line bg-bg/95 px-4 py-2 backdrop-blur">
          <StatusBar status={status} />
          <div className="flex items-center gap-2">
            {timed && (
              <Select aria-label="Time range" value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                {RANGES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>
            )}
            <Select aria-label="Auto refresh" title="Auto refresh" value={refresh} onChange={(e) => setRefresh(Number(e.target.value))}>
              {REFRESH.map(([value, label]) => <option key={value} value={value}>Auto: {label}</option>)}
            </Select>
            <Button variant="outline" size="icon" className="size-8" onClick={() => queries.invalidateQueries()} aria-label="Refresh now" title="Refresh now"><RefreshCw /></Button>
            <Button variant="outline" size="icon" className="size-8 md:hidden" onClick={signOut} aria-label="Sign out"><LogOut /></Button>
          </div>
        </header>
        {status?.warning && (
          <div role="alert" className={cn("flex items-center gap-2 border-b px-4 py-2", status.firewall_enabled ? "border-warn/30 bg-warn/10 text-warn" : "border-crit/40 bg-crit/15 text-crit")}>
            <AlertTriangle className="size-4 shrink-0" />{status.warning}
          </div>
        )}
        <main className="space-y-3 p-4">{children}</main>
      </div>
    </div>
  );
}
