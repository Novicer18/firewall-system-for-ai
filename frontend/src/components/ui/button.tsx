import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const button = cva(
  "inline-flex items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors disabled:opacity-40 disabled:pointer-events-none cursor-pointer [&_svg]:size-3.5",
  {
    variants: {
      variant: {
        default: "bg-accent text-[#06121f] hover:bg-accent/85",
        outline: "border border-line bg-panel hover:bg-raised",
        ghost: "hover:bg-raised text-muted hover:text-fg",
        danger: "bg-crit text-white hover:bg-crit/85",
      },
      size: { default: "h-8 px-3", sm: "h-7 px-2 text-xs", icon: "size-7" },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export function Button({ className, variant, size, type = "button", ...props }: ComponentProps<"button"> & VariantProps<typeof button>) {
  return <button type={type} className={cn(button({ variant, size }), className)} {...props} />;
}
