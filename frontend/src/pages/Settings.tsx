import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Empty, ErrorNote } from "@/components/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api";
import { useLive } from "@/lib/prefs";
import type { Settings as Values } from "@/lib/types";
import { utc } from "@/lib/utils";

interface Data {
  settings: Values;
  writable: boolean;
  last_master_change: { timestamp: string; admin_user: string; reason: string } | null;
}

const LAYER_SETTINGS = [
  ["layer_1_enabled", "Layer 1 · Rules", "Regex and keyword matching"],
  ["layer_2_enabled", "Layer 2 · Classifier", "Local ONNX prompt-injection model"],
  ["layer_3_enabled", "Layer 3 · LLM judge", "Second opinion on uncertain prompts"],
  ["output_scanner_enabled", "Output scanner", "Leaked system prompt, personal data and secrets"],
];

export default function Settings() {
  const queries = useQueryClient();
  const { data, error } = useLive<Data>("/settings");
  const [draft, setDraft] = useState<Values | null>(null);
  const [disabling, setDisabling] = useState(false);
  const [reason, setReason] = useState("");
  const saved = () => { setDraft(null); queries.invalidateQueries(); };
  const save = useMutation({ mutationFn: (body: Values) => api("/settings", { method: "PUT", body }), onSuccess: saved });
  const master = useMutation({
    mutationFn: (enabled: boolean) => api("/settings/master", { method: "POST", body: { enabled, reason } }),
    onSuccess: () => { setDisabling(false); setReason(""); saved(); },
  });
  if (!data) return error ? <ErrorNote error={error} /> : <Empty text="Loading…" />;

  const values = draft ?? data.settings;
  const on = data.settings.pipeline.firewall_enabled !== false;
  const { low_confidence_threshold: low, high_confidence_threshold: high } = values.layer_2;
  const edit = (change: (v: Values) => void) => { const next = structuredClone(values); change(next); setDraft(next); };
  const threshold = (key: keyof Values["layer_2"], label: string, help: string) => (
    <label className="block">
      <span className="flex justify-between"><span className="font-semibold">{label}</span><span className="font-mono">{values.layer_2[key].toFixed(2)}</span></span>
      <span className="text-muted">{help}</span>
      <input type="range" min={0} max={1} step={0.01} value={values.layer_2[key]} className="mt-1 w-full accent-accent"
        onChange={(e) => edit((v) => { v.layer_2[key] = Number(e.target.value); })} />
    </label>
  );

  return (
    <div className="max-w-3xl space-y-3">
      <ErrorNote error={error ?? save.error ?? master.error} />
      {!data.writable && <ErrorNote error="Settings are read-only: FIREWALL_RUNTIME_CONFIG_PATH is not set." />}
      <Panel title="Master control" actions={<Badge tone={on ? "ok" : "crit"}>{on ? "PROTECTING" : "BYPASSED"}</Badge>}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p>{on ? "Enabled layers inspect every request and response." : "All traffic is forwarded without any inspection."}</p>
            {data.last_master_change && (
              <p className="text-muted">Last change {utc(data.last_master_change.timestamp)} UTC by {data.last_master_change.admin_user}
                {data.last_master_change.reason && ` — ${data.last_master_change.reason}`}</p>
            )}
          </div>
          {on
            ? <Button variant="danger" disabled={!data.writable} onClick={() => setDisabling(true)}>Disable firewall</Button>
            : <Button disabled={!data.writable || master.isPending} onClick={() => master.mutate(true)}>Enable firewall</Button>}
        </div>
      </Panel>
      <Panel title="Protection layers" flush>
        {LAYER_SETTINGS.map(([key, label, help]) => (
          <label key={key} className="flex items-center justify-between gap-3 border-b border-line/60 px-3 py-2.5 last:border-0">
            <span><span className="block font-semibold">{label}</span><span className="text-muted">{help}</span></span>
            <Switch checked={values.pipeline[key]} onCheckedChange={(c) => edit((v) => { v.pipeline[key] = c; })} />
          </label>
        ))}
      </Panel>
      <Panel title="Classifier thresholds">
        <div className="space-y-4">
          {threshold("low_confidence_threshold", "Allow at or below", "Lower scores are forwarded to the model.")}
          {threshold("high_confidence_threshold", "Block at or above", "Higher scores are blocked. Scores in between go to the LLM judge.")}
          {low >= high && <p className="text-crit">The allow threshold must be lower than the block threshold.</p>}
        </div>
      </Panel>
      <Panel title="When output scanning finds something">
        <div className="flex items-center gap-3">
          <Select aria-label="Output action" value={values.output_scanner.on_detect}
            onChange={(e) => edit((v) => { v.output_scanner.on_detect = e.target.value as Values["output_scanner"]["on_detect"]; })}>
            <option value="redact">Redact the finding</option>
            <option value="block">Block the response</option>
            <option value="warn">Allow and record a warning</option>
          </Select>
          <span className="text-muted">Detected secrets are always blocked.</span>
        </div>
      </Panel>
      {draft && (
        <div className="sticky bottom-3 flex items-center justify-end gap-2 rounded-lg border border-accent/40 bg-raised p-2">
          <span className="mr-auto pl-1">Unsaved changes</span>
          <Button variant="outline" onClick={() => setDraft(null)}>Discard</Button>
          <Button disabled={!data.writable || low >= high || save.isPending} onClick={() => save.mutate(values)}>Save settings</Button>
        </div>
      )}
      <Dialog open={disabling} onClose={() => setDisabling(false)} title="Disable the firewall?"
        description="Prompts and responses will pass with no inspection until it is enabled again.">
        <Input className="w-full" placeholder="Reason (required, recorded in the audit log)" aria-label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
        <div className="mt-3 flex justify-end gap-2">
          <Button variant="outline" onClick={() => setDisabling(false)}>Cancel</Button>
          <Button variant="danger" disabled={!reason.trim() || master.isPending} onClick={() => master.mutate(false)}>Disable firewall</Button>
        </div>
      </Dialog>
    </div>
  );
}
