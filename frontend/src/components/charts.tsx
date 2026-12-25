import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Empty } from "./feedback";

const axis = { stroke: "#8593a4", fontSize: 11, tickLine: false, axisLine: false } as const;
const tooltip = {
  contentStyle: { background: "#171e27", border: "1px solid #232c38", borderRadius: 6, fontSize: 12 },
  labelStyle: { color: "#8593a4" },
  cursor: { fill: "#ffffff08" },
} as const;
const grid = <CartesianGrid stroke="#232c38" vertical={false} />;

const label = (bucket: "hour" | "day", hours: number) => (value: string) => {
  const iso = new Date(value).toISOString();
  return bucket === "day" ? iso.slice(5, 10) : hours > 24 ? iso.slice(5, 13).replace("T", " ") + "h" : iso.slice(11, 16);
};

export function TrafficChart({ data, bucket, hours }: {
  data: { bucket_start: string; total_requests: number; blocked_requests: number }[]; bucket: "hour" | "day"; hours: number;
}) {
  if (!data.length) return <Empty text="No traffic in this period." />;
  // Fill empty buckets with zero so quiet periods are not drawn as a straight line.
  const step = bucket === "day" ? 86_400_000 : 3_600_000;
  const found = new Map(data.map((d) => [Math.floor(Date.parse(d.bucket_start) / step), d]));
  const last = Math.floor(Date.now() / step);
  const count = Math.max(2, Math.ceil((hours * 3_600_000) / step) + 1);
  const points = Array.from({ length: count }, (_, i) => {
    const slot = last - (count - 1 - i);
    const row = found.get(slot);
    const blocked = row?.blocked_requests ?? 0;
    return { time: new Date(slot * step).toISOString(), blocked, allowed: (row?.total_requests ?? 0) - blocked };
  });
  return (
    <ResponsiveContainer width="100%" height={240}>
      <AreaChart data={points} margin={{ left: -20, right: 8, top: 4 }}>
        {grid}
        <XAxis dataKey="time" tickFormatter={label(bucket, hours)} minTickGap={32} {...axis} />
        <YAxis allowDecimals={false} {...axis} />
        <Tooltip {...tooltip} labelFormatter={(v) => label(bucket, hours)(String(v)) + " UTC"} />
        <Area type="monotone" dataKey="allowed" name="Allowed" stackId="1" stroke="#3fb97f" fill="#3fb97f33" isAnimationActive={false} />
        <Area type="monotone" dataKey="blocked" name="Blocked" stackId="1" stroke="#ef4f5f" fill="#ef4f5f55" isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function HBars({ data, color = "#4c9aff" }: { data: { name: string; value: number }[]; color?: string }) {
  if (!data.some((d) => d.value)) return <Empty text="Nothing blocked in this period." />;
  return (
    <ResponsiveContainer width="100%" height={Math.max(96, data.length * 34)}>
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 8 }}>
        <XAxis type="number" hide allowDecimals={false} />
        <YAxis type="category" dataKey="name" width={130} {...axis} />
        <Tooltip {...tooltip} />
        <Bar dataKey="value" name="Blocked" fill={color} radius={[0, 3, 3, 0]} barSize={14} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function RiskChart({ data }: { data: { name: string; value: number }[] }) {
  if (!data.some((d) => d.value)) return <Empty />;
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ left: -20, right: 8 }}>
        {grid}
        <XAxis dataKey="name" {...axis} />
        <YAxis allowDecimals={false} {...axis} />
        <Tooltip {...tooltip} />
        <Bar dataKey="value" name="Requests" isAnimationActive={false}>
          {data.map((d) => <Cell key={d.name} fill={Number(d.name) >= 0.8 ? "#ef4f5f" : Number(d.name) >= 0.3 ? "#e5a23b" : "#3fb97f"} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function LatencyChart({ data, bucket, hours }: {
  data: { bucket_start: string; avg_ms: number | null; p95_ms: number | null }[]; bucket: "hour" | "day"; hours: number;
}) {
  if (!data.length) return <Empty />;
  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={data} margin={{ left: -10, right: 8 }}>
        {grid}
        <XAxis dataKey="bucket_start" tickFormatter={label(bucket, hours)} minTickGap={32} {...axis} />
        <YAxis unit=" ms" width={64} {...axis} />
        <Tooltip {...tooltip} labelFormatter={(v) => label(bucket, hours)(String(v)) + " UTC"} formatter={(v) => `${Number(v).toFixed(1)} ms`} />
        <Line dataKey="avg_ms" name="Average" stroke="#4c9aff" dot={data.length < 3} isAnimationActive={false} />
        <Line dataKey="p95_ms" name="p95" stroke="#e5a23b" dot={data.length < 3} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
