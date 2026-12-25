import { ChevronLeft, ChevronRight, Download, Search, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import EventSheet from "@/components/EventSheet";
import EventTable from "@/components/EventTable";
import { Empty, ErrorNote } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { useLive, usePrefs } from "@/lib/prefs";
import type { EventRow } from "@/lib/types";
import { LAYERS, num } from "@/lib/utils";

const PAGE_SIZE = 25;

export default function Events() {
  const { hours } = usePrefs();
  // Filters live in the address bar, so a view can be bookmarked or shared.
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [ip, setIp] = useState(params.get("ip") ?? "");
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { setQ(params.get("q") ?? ""); setIp(params.get("ip") ?? ""); }, [params]);

  const set = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries({ page: "", ...changes })) value ? next.set(key, value) : next.delete(key);
    setParams(next);
  };
  const page = Number(params.get("page") ?? 1);
  const query = new URLSearchParams(params);
  query.set("hours", String(hours));
  query.delete("page");
  const { data, error } = useLive<{ items: EventRow[]; total: number }>(`/events?${query}&page=${page}&page_size=${PAGE_SIZE}`);
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));

  return (
    <>
      <Card className="flex flex-wrap items-center gap-2 p-2">
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e: FormEvent) => { e.preventDefault(); set({ q: q.trim(), ip: ip.trim() }); }}>
          <Input className="w-64" placeholder="Search prompt text" aria-label="Search prompt text" value={q} onChange={(e) => setQ(e.target.value)} maxLength={200} />
          <Input className="w-40" placeholder="Source IP" aria-label="Source IP" value={ip} onChange={(e) => setIp(e.target.value)} />
          <Button type="submit" variant="outline"><Search />Search</Button>
        </form>
        <Select aria-label="Action" value={params.get("action") ?? ""} onChange={(e) => set({ action: e.target.value })}>
          <option value="">All actions</option>
          {["BLOCKED", "REDACTED", "PASSED", "BYPASSED"].map((a) => <option key={a}>{a}</option>)}
        </Select>
        <Select aria-label="Layer" value={params.get("layer") ?? ""} onChange={(e) => set({ layer: e.target.value })}>
          <option value="">All layers</option>
          {["LAYER_1", "LAYER_2", "LAYER_3", "OUTPUT_SCANNER", "NONE"].map((l) => <option key={l} value={l}>{l === "NONE" ? "No layer" : LAYERS[l]}</option>)}
        </Select>
        <Select aria-label="Minimum risk" value={params.get("min_risk") ?? ""} onChange={(e) => set({ min_risk: e.target.value })}>
          <option value="">Any risk</option>
          <option value="0.35">Risk ≥ 0.35</option>
          <option value="0.85">Risk ≥ 0.85</option>
        </Select>
        {params.size > 0 && <Button variant="ghost" onClick={() => setParams({})}><X />Clear</Button>}
        <a href={`/api/events.csv?${query}`} download className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-md border border-line px-3 font-medium hover:bg-raised">
          <Download className="size-3.5" />Export CSV
        </a>
      </Card>
      <ErrorNote error={error} />
      <Card>
        {data ? <EventTable rows={data.items} onOpen={setOpen} /> : <Empty text="Loading…" />}
        <footer className="flex items-center justify-between px-3 py-2 text-muted">
          <span>{num(data?.total)} events</span>
          <span className="flex items-center gap-2">
            Page {page} of {pages}
            <Button variant="outline" size="icon" aria-label="Previous page" disabled={page <= 1} onClick={() => set({ page: String(page - 1) })}><ChevronLeft /></Button>
            <Button variant="outline" size="icon" aria-label="Next page" disabled={page >= pages} onClick={() => set({ page: String(page + 1) })}><ChevronRight /></Button>
          </span>
        </footer>
      </Card>
      <EventSheet id={open} onClose={() => setOpen(null)} />
    </>
  );
}
