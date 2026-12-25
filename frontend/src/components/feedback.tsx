export function Empty({ text = "No data for this period." }: { text?: string }) {
  return <div className="flex h-full min-h-24 items-center justify-center p-4 text-muted">{text}</div>;
}

export function ErrorNote({ error }: { error: unknown }) {
  if (!error) return null;
  return (
    <div role="alert" className="rounded-md border border-crit/40 bg-crit/10 px-3 py-2 text-crit">
      {error instanceof Error ? error.message : String(error)}
    </div>
  );
}
