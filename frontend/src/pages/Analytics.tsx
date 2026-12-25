import { Link } from "react-router-dom";
import { LatencyChart, RiskChart } from "@/components/charts";
import { Empty, ErrorNote } from "@/components/feedback";
import { Badge, severityTone } from "@/components/ui/badge";
import { Panel } from "@/components/ui/card";
import { Table, Td, Th } from "@/components/ui/table";
import { useLive, usePrefs } from "@/lib/prefs";
import type { Analytics as Data } from "@/lib/types";
import { num, pretty } from "@/lib/utils";

export default function Analytics() {
  const { hours } = usePrefs();
  const { data, error } = useLive<Data>(`/analytics?hours=${hours}`);
  if (!data) return error ? <ErrorNote error={error} /> : <Empty text="Loading…" />;

  const risk = data.risk.map((r, i) => ({ name: Number(r.bin_start ?? r.low ?? i / 10).toFixed(1), value: r.count ?? 0 }));

  return (
    <>
      <ErrorNote error={error} />
      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title="Inspection latency"><LatencyChart data={data.latency} bucket={data.bucket} hours={hours} /></Panel>
        <Panel title="Risk score distribution"><RiskChart data={risk} /></Panel>
        <Panel title="Top matched rules" flush>
          {!data.top_rules.length ? <Empty text="No rules matched." /> : (
            <Table>
              <thead><tr><Th>Rule</Th><Th>Category</Th><Th>Severity</Th><Th className="text-right">Hits</Th></tr></thead>
              <tbody>
                {data.top_rules.map((r) => (
                  <tr key={r.pattern}>
                    <Td className="font-mono">{r.pattern}</Td>
                    <Td>{r.category ? pretty(r.category) : "—"}</Td>
                    <Td>{r.severity ? <Badge tone={severityTone(r.severity)}>{r.severity}</Badge> : "—"}</Td>
                    <Td className="text-right font-semibold">{num(r.count)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Panel>
        <Panel title="Top source addresses" flush>
          {!data.top_clients.length ? <Empty /> : (
            <Table>
              <thead><tr><Th>Source IP</Th><Th className="text-right">Requests</Th><Th className="text-right">Blocked</Th><Th className="text-right">Block rate</Th></tr></thead>
              <tbody>
                {data.top_clients.map((c) => (
                  <tr key={c.client_ip}>
                    <Td><Link className="font-mono text-accent hover:underline" to={`/events?ip=${encodeURIComponent(c.client_ip)}`}>{c.client_ip}</Link></Td>
                    <Td className="text-right">{num(c.total_requests)}</Td>
                    <Td className="text-right">{num(c.blocked_requests)}</Td>
                    <Td className="text-right">{c.total_requests ? Math.round((c.blocked_requests / c.total_requests) * 100) : 0}%</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Panel>
      </div>
      <Panel title="Output scanner findings" flush>
        {!data.output_flags.length ? <Empty text="No leaks detected in model output." /> : (
          <Table>
            <thead><tr><Th>Finding</Th><Th>Action</Th><Th className="text-right">Requests</Th></tr></thead>
            <tbody>
              {data.output_flags.map((f) => (
                <tr key={f.category + f.action}>
                  <Td>{pretty(f.category)}</Td>
                  <Td><Badge tone={f.action === "BLOCK" ? "crit" : "warn"}>{f.action || "FLAGGED"}</Badge></Td>
                  <Td className="text-right">{num(f.count)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Panel>
    </>
  );
}
