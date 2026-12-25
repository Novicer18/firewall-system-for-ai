import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const tones = {
  neutral: "border-line text-muted",
  ok: "border-ok/40 bg-ok/10 text-ok",
  warn: "border-warn/40 bg-warn/10 text-warn",
  high: "border-high/40 bg-high/10 text-high",
  crit: "border-crit/40 bg-crit/10 text-crit",
  info: "border-accent/40 bg-accent/10 text-accent",
};
export type Tone = keyof typeof tones;

export function Badge({ tone = "neutral", className, ...props }: ComponentProps<"span"> & { tone?: Tone }) {
  return (
    <span className={cn("inline-flex items-center rounded border px-1.5 py-px text-[11px] font-semibold whitespace-nowrap", tones[tone], className)} {...props} />
  );
}

export const actionTone = (action: string): Tone =>
  action === "BLOCKED" ? "crit" : action === "REDACTED" ? "warn" : "ok";

export const severityTone = (severity?: string): Tone =>
  severity === "CRITICAL" ? "crit" : severity === "HIGH" ? "high" : severity === "MEDIUM" ? "warn" : "neutral";
