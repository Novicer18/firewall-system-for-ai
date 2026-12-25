import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

export const num = (n: number | null | undefined) => (n == null ? "—" : n.toLocaleString("en-US"));

export const ms = (n: number | null | undefined) =>
  n == null ? "—" : n >= 1000 ? `${(n / 1000).toFixed(2)} s` : `${n.toFixed(1)} ms`;

/** Timestamps are shown in UTC, matching the stored logs. */
export const utc = (value: string | null | undefined, seconds = true) =>
  value ? new Date(value).toISOString().replace("T", " ").slice(0, seconds ? 19 : 16) : "—";

export const pretty = (value: string) =>
  value.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

export const LAYERS: Record<string, string> = {
  LAYER_1: "Layer 1 · Rules",
  LAYER_2: "Layer 2 · Classifier",
  LAYER_3: "Layer 3 · LLM judge",
  OUTPUT_SCANNER: "Output scanner",
  NONE: "—",
};
