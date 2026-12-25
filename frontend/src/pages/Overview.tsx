import { useState } from "react";
import { Link } from "react-router-dom";
import { TrafficChart, HBars } from "@/components/charts";
import EventSheet from "@/components/EventSheet";
import EventTable from "@/components/EventTable";
import { Empty, ErrorNote } from "@/components/feedback";
import { Card, Panel } from "@/components/ui/card";
import { useLive, usePrefs } from "@/lib/prefs";
import type { Overview as Data } from "@/lib/types";
import { cn, LAYERS, ms, num, pretty } from "@/lib/utils";

function Kpi({ label, value, previous, current, tone }: { label: string; value: string; current?: number; previous?: number; tone?: string }) {
  const change = previous ? Math.round((((current ?? 0) - previous) / previous) * 100) : null;
  return (
    <Card className="px-3 py-2.5">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{label}</div>
      <div className={cn("mt-1 text-2xl font-semibold", tone)}>{value}</div>
      <div className="text-[11px] text-muted">{change == null ? "No earlier data to compare" : `${change > 0 ? "+" : ""}${change}% vs previous period`}</div>
    </Card>
  );
}

export default function Overview() {
  const { hours } = usePrefs();
  const [open, setOpen] = useState<string | null>(null);
  const { data, error } = useLive<Data>(`/overview?hours=${hours}`);
  if (!data) return error ? <ErrorNote error={error} /> : <Empty text="Loading…" />;
  const { kpis: k, previous: p } = data;

  return (
    <>
      <ErrorNote error={error} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="Requests" value={num(k.total_requests)} current={k.total_requests} previous={p.total_requests} />
        <Kpi label="Blocked" value={num(k.blocked_requests)} current={k.blocked_requests} previous={p.blocked_requests} tone={k.blocked_requests ? "text-crit" : ""} />
        <Kpi label="Block rate" value={`${(k.block_rate * 100).toFixed(1)}%`} current={k.block_rate} previous={p.block_rate} />
        <Kpi label="p95 inspection" value={ms(k.total_requests ? k.p95_latency_ms : null)} current={k.p95_latency_ms} previous={p.p95_latency_ms} />
        <Kpi label="Bypassed" value={num(k.bypassed_requests)} current={k.bypassed_requests} previous={p.bypassed_requests} tone={k.bypassed_requests ? "text-warn" : ""} />
      </div>
      <div className="grid gap-3 xl:grid-cols-3">
        <Panel title="Traffic" className="xl:col-span-2"><TrafficChart data={data.series} bucket={data.bucket} hours={hours} /></Panel>
        <Panel title="Threat categories">
          <HBars color="#ef4f5f" data={Object.entries(data.categories).map(([name, value]) => ({ name: pretty(name), value }))} />
        </Panel>
      </div>
      <Panel title="Inspection pipeline" flush>
        <div className="grid divide-line max-md:divide-y md:grid-cols-4 md:divide-x">
          {["LAYER_1", "LAYER_2", "LAYER_3", "OUTPUT_SCANNER"].map((layer) => (
            <div key={layer} className="px-3 py-2.5">
              <div className="font-semibold">{LAYERS[layer]}</div>
              <div className="mt-1 flex items-baseline justify-between">
                <span><b className="text-lg">{num(data.layers[layer] ?? 0)}</b> <span className="text-muted">blocked</span></span>
                <span className="font-mono text-muted" title="Average measured time">{ms(data.layer_latency[layer])}</span>
              </div>
            </div>
          ))}
        </div>
      </Panel>
      <Panel title="Latest blocked requests" flush actions={<Link to="/events?action=BLOCKED" className="text-xs text-accent hover:underline">View all</Link>}>
        <EventTable rows={data.alerts} onOpen={setOpen} />
      </Panel>
      <EventSheet id={open} onClose={() => setOpen(null)} />
    </>
  );
}
