import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Empty, ErrorNote } from "@/components/feedback";
import { Badge, severityTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Table, Td, Th } from "@/components/ui/table";
import { api } from "@/lib/api";
import { useLive } from "@/lib/prefs";
import type { Rule } from "@/lib/types";
import { pretty } from "@/lib/utils";

const TYPES = ["KEYWORD", "REGEX", "EXCLUSION"];
const CATEGORIES = ["JAILBREAK", "PROMPT_LEAK", "SYSTEM_OVERRIDE", "PII"];
const SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
const BLANK: Rule = { rule_id: "", rule_type: "KEYWORD", category: "JAILBREAK", severity: "HIGH", pattern: "", description: "", is_active: true };

function RuleForm({ rule, isNew, onDone }: { rule: Rule; isNew: boolean; onDone: () => void }) {
  const queries = useQueryClient();
  const [form, setForm] = useState(rule);
  const set = (key: keyof Rule, value: string) => setForm((f) => ({ ...f, [key]: value }));
  const save = useMutation({
    mutationFn: () => {
      const body = { ...form, description: form.description ?? "" };
      if (isNew) return api("/rules", { method: "POST", body });
      const { rule_id, ...changes } = body;
      return api(`/rules/${encodeURIComponent(rule_id)}`, { method: "PATCH", body: changes });
    },
    onSuccess: () => { queries.invalidateQueries(); onDone(); },
  });
  const choose = (key: "rule_type" | "category" | "severity", label: string, options: string[]) => (
    <label className="block space-y-1">
      <span className="text-muted">{label}</span>
      <Select className="w-full" value={form[key]} onChange={(e) => set(key, e.target.value)}>
        {options.map((o) => <option key={o}>{o}</option>)}
      </Select>
    </label>
  );

  return (
    <form className="space-y-3" onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate(); }}>
      <label className="block space-y-1">
        <span className="text-muted">Rule ID (capitals, digits, underscores)</span>
        <Input className="w-full font-mono" value={form.rule_id} disabled={!isNew} onChange={(e) => set("rule_id", e.target.value.toUpperCase())} placeholder="RULE_CUSTOM_01" required />
      </label>
      <div className="grid grid-cols-3 gap-2">
        {choose("rule_type", "Type", TYPES)}
        {choose("category", "Category", CATEGORIES)}
        {choose("severity", "Severity", SEVERITIES)}
      </div>
      <label className="block space-y-1">
        <span className="text-muted">{form.rule_type === "REGEX" ? "Regular expression" : "Phrase"}</span>
        <Textarea className="w-full" value={form.pattern} onChange={(e) => set("pattern", e.target.value)} maxLength={500} required />
      </label>
      <label className="block space-y-1">
        <span className="text-muted">Description</span>
        <Input className="w-full" value={form.description ?? ""} onChange={(e) => set("description", e.target.value)} maxLength={200} />
      </label>
      <ErrorNote error={save.error} />
      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onDone}>Cancel</Button>
        <Button type="submit" disabled={save.isPending}>{isNew ? "Add rule" : "Save changes"}</Button>
      </div>
    </form>
  );
}

export default function Rules() {
  const queries = useQueryClient();
  const { data, error } = useLive<Rule[]>("/rules");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [editing, setEditing] = useState<{ rule: Rule; isNew: boolean } | null>(null);
  const [deleting, setDeleting] = useState<Rule | null>(null);
  const done = () => queries.invalidateQueries();
  const toggle = useMutation({
    mutationFn: (r: Rule) => api(`/rules/${encodeURIComponent(r.rule_id)}`, { method: "PATCH", body: { is_active: !r.is_active } }),
    onSuccess: done,
  });
  const remove = useMutation({
    mutationFn: (r: Rule) => api(`/rules/${encodeURIComponent(r.rule_id)}`, { method: "DELETE" }),
    onSuccess: () => { setDeleting(null); done(); },
  });

  const needle = search.toLowerCase();
  const rows = (data ?? []).filter((r) => (!category || r.category === category) && `${r.rule_id} ${r.pattern} ${r.description ?? ""}`.toLowerCase().includes(needle));

  return (
    <>
      <Card className="flex flex-wrap items-center gap-2 p-2">
        <Input className="w-64" placeholder="Filter rules" aria-label="Filter rules" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{pretty(c)}</option>)}
        </Select>
        <span className="text-muted">{rows.filter((r) => r.is_active).length} enabled of {rows.length}</span>
        <Button className="ml-auto" onClick={() => setEditing({ rule: BLANK, isNew: true })}><Plus />Add rule</Button>
      </Card>
      <ErrorNote error={error ?? toggle.error} />
      <Card>
        {!data ? <Empty text="Loading…" /> : !rows.length ? <Empty text="No rules match." /> : (
          <Table>
            <thead><tr><Th>On</Th><Th>Rule</Th><Th>Severity</Th><Th>Category</Th><Th>Type</Th><Th>Pattern</Th><Th /></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.rule_id} className={r.is_active ? "hover:bg-raised" : "opacity-55 hover:bg-raised"}>
                  <Td><Switch checked={r.is_active} onCheckedChange={() => toggle.mutate(r)} aria-label={`Enable ${r.rule_id}`} /></Td>
                  <Td><div className="font-mono">{r.rule_id}</div><div className="max-w-64 truncate text-[11px] text-muted" title={r.description ?? ""}>{r.description}</div></Td>
                  <Td><Badge tone={severityTone(r.severity)}>{r.severity}</Badge></Td>
                  <Td className="whitespace-nowrap">{pretty(r.category)}</Td>
                  <Td><Badge>{r.rule_type}</Badge></Td>
                  <Td className="w-2/5 max-w-0 truncate font-mono text-muted" title={r.pattern}>{r.pattern}</Td>
                  <Td className="whitespace-nowrap text-right">
                    <Button variant="ghost" size="icon" aria-label={`Edit ${r.rule_id}`} onClick={() => setEditing({ rule: r, isNew: false })}><Pencil /></Button>
                    <Button variant="ghost" size="icon" aria-label={`Delete ${r.rule_id}`} onClick={() => setDeleting(r)}><Trash2 /></Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <Dialog open={!!editing} onClose={() => setEditing(null)} title={editing?.isNew ? "Add detection rule" : "Edit detection rule"}>
        {editing && <RuleForm {...editing} onDone={() => setEditing(null)} />}
      </Dialog>
      <Dialog open={!!deleting} onClose={() => setDeleting(null)} title="Delete rule" description="This cannot be undone. Disabling the rule keeps it for later.">
        <p className="mb-3 font-mono">{deleting?.rule_id}</p>
        <ErrorNote error={remove.error} />
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setDeleting(null)}>Cancel</Button>
          <Button variant="danger" disabled={remove.isPending} onClick={() => deleting && remove.mutate(deleting)}>Delete rule</Button>
        </div>
      </Dialog>
    </>
  );
}
