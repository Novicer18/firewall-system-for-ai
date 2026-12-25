export interface Status {
  gateway: boolean;
  database: boolean;
  active_layers: string[];
  rules_loaded: number | null;
  classifier: { enabled: boolean; loaded: boolean } | null;
  warning: string | null;
  judge_key_configured: boolean;
  fail_open: boolean;
  firewall_enabled: boolean;
}

export interface Kpis {
  total_requests: number;
  blocked_requests: number;
  bypassed_requests: number;
  safe_requests: number;
  block_rate: number;
  avg_latency_ms: number;
  p95_latency_ms: number;
}

export interface EventRow {
  request_id: string;
  created_at: string;
  client_ip: string;
  application_id: string;
  target_model: string;
  action_taken: "PASSED" | "BLOCKED" | "REDACTED";
  triggered_layer: string;
  risk_score: number;
  output_flagged: boolean;
  prompt_preview: string;
}

export interface EventDetail extends Omit<EventRow, "prompt_preview"> {
  raw_prompt: string;
  system_instruction: string | null;
  execution_time_ms: number;
  layer_details: Record<string, any> | null;
  detected_patterns: string[] | null;
  output_completion: string | null;
}

export interface Overview {
  kpis: Kpis;
  previous: Kpis;
  series: { bucket_start: string; total_requests: number; blocked_requests: number }[];
  bucket: "hour" | "day";
  layers: Record<string, number>;
  categories: Record<string, number>;
  layer_latency: Record<string, number>;
  alerts: EventRow[];
}

export interface Analytics {
  bucket: "hour" | "day";
  latency: { bucket_start: string; avg_ms: number | null; p95_ms: number | null }[];
  risk: Record<string, number>[];
  top_rules: { pattern: string; count: number; category?: string; severity?: string }[];
  top_clients: { client_ip: string; total_requests: number; blocked_requests: number }[];
  output_flags: { category: string; action: string; count: number }[];
}

export interface Rule {
  rule_id: string;
  rule_type: "REGEX" | "KEYWORD" | "EXCLUSION";
  category: string;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  pattern: string;
  description: string | null;
  is_active: boolean;
}

export interface Settings {
  pipeline: Record<string, boolean>;
  layer_2: { low_confidence_threshold: number; high_confidence_threshold: number };
  output_scanner: { on_detect: "block" | "redact" | "warn" };
}
