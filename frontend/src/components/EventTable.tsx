import type { EventRow } from "@/lib/types";
import { cn, LAYERS, utc } from "@/lib/utils";
import { Empty } from "./feedback";
import { actionTone, Badge } from "./ui/badge";
import { Table, Td, Th } from "./ui/table";

export function Risk({ score }: { score: number }) {
  const color = score >= 0.85 ? "bg-crit" : score >= 0.35 ? "bg-warn" : "bg-ok";
  return (
    <span className="inline-flex items-center gap-2 font-mono">
      <span className="h-1.5 w-12 overflow-hidden rounded bg-raised"><i className={cn("block h-full", color)} style={{ width: `${score * 100}%` }} /></span>
      {score.toFixed(2)}
    </span>
  );
}

export default function EventTable({ rows, onOpen }: { rows: EventRow[]; onOpen: (id: string) => void }) {
  if (!rows.length) return <Empty text="No events match." />;
  return (
    <Table>
      <thead>
        <tr><Th>Time (UTC)</Th><Th>Action</Th><Th>Stopped by</Th><Th>Risk</Th><Th>Source IP</Th><Th>Application</Th><Th>Prompt</Th></tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.request_id} onClick={() => onOpen(row.request_id)} className="cursor-pointer hover:bg-raised">
            <Td className={cn("border-l-2 font-mono whitespace-nowrap", row.action_taken === "BLOCKED" ? "border-l-crit" : row.action_taken === "REDACTED" ? "border-l-warn" : "border-l-transparent")}>
              {/* A real button so the row can be opened from the keyboard. */}
              <button type="button" className="cursor-pointer">{utc(row.created_at)}</button>
            </Td>
            <Td><Badge tone={actionTone(row.action_taken)}>{row.action_taken}</Badge></Td>
            <Td className="whitespace-nowrap">{LAYERS[row.triggered_layer] ?? row.triggered_layer}</Td>
            <Td><Risk score={row.risk_score} /></Td>
            <Td className="font-mono">{row.client_ip}</Td>
            <Td>{row.application_id}</Td>
            <Td className="max-w-0 w-2/5 truncate text-muted">{row.prompt_preview}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}
