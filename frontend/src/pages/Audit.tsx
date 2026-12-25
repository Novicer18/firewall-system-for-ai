import { Empty, ErrorNote } from "@/components/feedback";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, Td, Th } from "@/components/ui/table";
import { useLive } from "@/lib/prefs";
import { pretty, utc } from "@/lib/utils";

interface Entry { timestamp: string; admin_user: string; action: string; target_rule_id: string | null; change_details: unknown }

export default function Audit() {
  const { data, error } = useLive<Entry[]>("/audit");
  return (
    <>
      <ErrorNote error={error} />
      <Card>
        {!data ? <Empty text="Loading…" /> : !data.length ? <Empty text="No administrator actions yet." /> : (
          <Table>
            <thead><tr><Th>Time (UTC)</Th><Th>Admin</Th><Th>Action</Th><Th>Target</Th><Th>Details</Th></tr></thead>
            <tbody>
              {data.map((a, i) => (
                <tr key={a.timestamp + i} className="align-top">
                  <Td className="font-mono whitespace-nowrap">{utc(a.timestamp)}</Td>
                  <Td>{a.admin_user}</Td>
                  <Td><Badge tone={a.action.includes("DELETED") ? "crit" : "info"}>{pretty(a.action)}</Badge></Td>
                  <Td className="font-mono">{a.target_rule_id ?? "—"}</Td>
                  <Td>
                    <details>
                      <summary className="cursor-pointer text-accent">Show</summary>
                      <pre className="mt-1 max-w-xl overflow-auto rounded border border-line bg-bg p-2 text-[11px]">{JSON.stringify(a.change_details, null, 2)}</pre>
                    </details>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
