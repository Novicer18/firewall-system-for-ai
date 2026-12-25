import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const Table = ({ className, ...props }: ComponentProps<"table">) => (
  <div className="overflow-x-auto"><table className={cn("w-full border-collapse text-left", className)} {...props} /></div>
);
export const Th = ({ className, ...props }: ComponentProps<"th">) => (
  <th className={cn("border-b border-line px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted whitespace-nowrap", className)} {...props} />
);
export const Td = ({ className, ...props }: ComponentProps<"td">) => (
  <td className={cn("border-b border-line/60 px-3 py-1.5 align-middle", className)} {...props} />
);
