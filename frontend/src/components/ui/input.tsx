import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const field = "rounded-md border border-line bg-bg px-2.5 text-fg placeholder:text-muted/60 disabled:opacity-50";

export const Input = ({ className, ...props }: ComponentProps<"input">) => (
  <input className={cn(field, "h-8", className)} {...props} />
);
export const Textarea = ({ className, ...props }: ComponentProps<"textarea">) => (
  <textarea className={cn(field, "min-h-20 py-2 font-mono", className)} {...props} />
);
/** A native select: keyboard friendly and no extra code. */
export const Select = ({ className, ...props }: ComponentProps<"select">) => (
  <select className={cn(field, "h-8 cursor-pointer", className)} {...props} />
);
