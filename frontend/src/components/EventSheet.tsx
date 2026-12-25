import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import type { EventDetail } from "@/lib/types";
import { LAYERS, ms, pretty, utc } from "@/lib/utils";
import { Risk } from "./EventTable";
import { Empty, ErrorNote } from "./feedback";
import { actionTone, Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="mt-4">
    <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">{title}</h3>
    {children}
  </div>
);
const Code = ({ text }: { text: string }) => (
  <pre className="max-h-56 overflow-auto rounded-md border border-line bg-bg p-3 font-mono text-xs whitespace-pre-wrap break-words">{text}</pre>
);

/** Shows only what the pipeline actually recorded for this request. */
function Trace({ event }: { event: EventDetail }) {
  const details = event.layer_details ?? {};
  if (details.firewall_master === "OFF") return <p className="text-warn">The firewall was switched off: no inspection ran.</p>;
  if (details.ip_blocklist) return <p>Refused because the source address is on the blocklist.</p>;
  const rows = [["layer_1", "LAYER_1"], ["layer_2", "LAYER_2"], ["layer_3", "LAYER_3"], ["output_scanner", "OUTPUT_SCANNER"]];
  return (
    <ol className="space-y-1">
      {rows.map(([key, layer]) => {
        const d = details[key];
        let text = "No record";
        if (d && key === "layer_1") text = d.matched ? `Matched ${d.rule_id} (${d.category}, ${d.severity})` : "No rule matched";
        else if (d && key === "layer_2") text = d.score != null ? `Score ${Number(d.score).toFixed(4)}` : pretty(String(d.status));
        else if (d && key === "layer_3") text = d.decision ? `${d.decision}${d.degraded ? " (fallback)" : ""}${d.rationale ? ` — ${d.rationale}` : ""}` : pretty(String(d.status));
        else if (d) text = d.action ? `${d.action}${d.categories?.length ? ` · ${d.categories.join(", ")}` : ""}` : String(d.error ?? "Ran");
        return (
          <li key={key} className="flex items-start gap-3 rounded-md border border-line px-3 py-2">
            <span className="w-36 shrink-0 font-semibold">{LAYERS[layer]}</span>
            <span className={d ? "min-w-0 flex-1 break-words" : "flex-1 text-muted"}>{text}</span>
            {d?.time_ms != null && <span className="font-mono text-muted">{ms(d.time_ms)}</span>}
          </li>
        );
      })}
    </ol>
  );
}

export default function EventSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const queries = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const event = useQuery({ queryKey: ["event", id], queryFn: () => api<EventDetail>(`/events/${encodeURIComponent(id!)}`), enabled: !!id, placeholderData: undefined });
  const close = () => { setConfirm(false); block.reset(); remove.reset(); onClose(); };
  const block = useMutation({
    mutationFn: (ip: string) => api("/blocklist", { method: "POST", body: { client_ip: ip, reason: `Blocked from event ${id}` } }),
    onSuccess: () => queries.invalidateQueries(),
  });
  const remove = useMutation({
    mutationFn: () => api(`/events/${encodeURIComponent(id!)}`, { method: "DELETE" }),
    onSuccess: () => { close(); queries.invalidateQueries(); },
  });
  const e = event.data;

  return (
    <Dialog side open={!!id} onClose={close} title="Event detail" description={id ?? undefined}>
      <ErrorNote error={event.error ?? block.error ?? remove.error} />
      {!e ? (!event.error && <Empty text="Loading…" />) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={actionTone(e.action_taken)}>{e.action_taken}</Badge>
            <Badge>{LAYERS[e.triggered_layer] ?? e.triggered_layer}</Badge>
            <div className="ml-auto flex gap-2">
              <Button size="sm" variant="outline" disabled={block.isPending || block.isSuccess} onClick={() => block.mutate(e.client_ip)}>
                <Ban />{block.isSuccess ? "IP blocked" : "Block source IP"}
              </Button>
              <Button size="sm" variant={confirm ? "danger" : "outline"} disabled={remove.isPending} onClick={() => (confirm ? remove.mutate() : setConfirm(true))}>
                <Trash2 />{confirm ? "Confirm delete" : "Delete"}
              </Button>
            </div>
          </div>
          <dl className="mt-3 grid grid-cols-[130px_1fr] gap-y-1.5">
            {([["Time (UTC)", utc(e.created_at)], ["Source IP", e.client_ip], ["Application", e.application_id], ["Target model", e.target_model], ["Inspection time", ms(e.execution_time_ms)]] as const).map(([k, v]) => (
              <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="font-mono break-all">{v}</dd></div>
            ))}
            <dt className="text-muted">Risk score</dt><dd><Risk score={e.risk_score} /></dd>
          </dl>
          <Section title="Layer trace"><Trace event={e} /></Section>
          <Section title="Prompt (raw, may contain sensitive data)"><Code text={e.raw_prompt || "(empty)"} /></Section>
          {e.system_instruction && <Section title="System instruction"><Code text={e.system_instruction} /></Section>}
          {e.output_completion && <Section title="Model output"><Code text={e.output_completion} /></Section>}
        </>
      )}
    </Dialog>
  );
}
