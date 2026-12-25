import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Ban } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Empty, ErrorNote } from "@/components/feedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, Td, Th } from "@/components/ui/table";
import { api } from "@/lib/api";
import { useLive } from "@/lib/prefs";
import { utc } from "@/lib/utils";

interface Blocked { client_ip: string; reason: string; blocked_by: string; created_at: string }

export default function Blocklist() {
  const queries = useQueryClient();
  const { data, error } = useLive<Blocked[]>("/blocklist");
  const [ip, setIp] = useState("");
  const [reason, setReason] = useState("");
  const block = useMutation({
    mutationFn: () => api("/blocklist", { method: "POST", body: { client_ip: ip.trim(), reason } }),
    onSuccess: () => { setIp(""); setReason(""); queries.invalidateQueries(); },
  });
  const unblock = useMutation({
    mutationFn: (address: string) => api(`/blocklist/${encodeURIComponent(address)}`, { method: "DELETE" }),
    onSuccess: () => queries.invalidateQueries(),
  });

  return (
    <>
      <Card className="p-2">
        <form className="flex flex-wrap items-center gap-2" onSubmit={(e: FormEvent) => { e.preventDefault(); block.mutate(); }}>
          <Input className="w-48" placeholder="IP address" aria-label="IP address" value={ip} onChange={(e) => setIp(e.target.value)} required />
          <Input className="w-80" placeholder="Reason (optional)" aria-label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} />
          <Button type="submit" variant="danger" disabled={block.isPending}><Ban />Block address</Button>
          <span className="text-muted">The gateway applies changes within about 5 seconds.</span>
        </form>
      </Card>
      <ErrorNote error={error ?? block.error ?? unblock.error} />
      <Card>
        {!data ? <Empty text="Loading…" /> : !data.length ? <Empty text="No addresses are blocked." /> : (
          <Table>
            <thead><tr><Th>Source IP</Th><Th>Reason</Th><Th>Blocked by</Th><Th>Since (UTC)</Th><Th /></tr></thead>
            <tbody>
              {data.map((b) => (
                <tr key={b.client_ip}>
                  <Td className="font-mono">{b.client_ip}</Td>
                  <Td className="text-muted">{b.reason || "—"}</Td>
                  <Td>{b.blocked_by}</Td>
                  <Td className="font-mono">{utc(b.created_at)}</Td>
                  <Td className="text-right"><Button size="sm" variant="outline" disabled={unblock.isPending} onClick={() => unblock.mutate(b.client_ip)}>Unblock</Button></Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
