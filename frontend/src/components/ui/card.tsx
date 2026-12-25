import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("rounded-lg border border-line bg-panel", className)} {...props} />;
}

export function Panel({ title, actions, children, className, flush }: {
  title: string; actions?: ReactNode; children: ReactNode; className?: string; flush?: boolean;
}) {
  return (
    <Card className={cn("flex min-w-0 flex-col", className)}>
      <header className="flex min-h-10 items-center justify-between gap-2 border-b border-line px-3">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</h2>
        {actions}
      </header>
      <div className={cn("min-h-0 flex-1", !flush && "p-3")}>{children}</div>
    </Card>
  );
}
