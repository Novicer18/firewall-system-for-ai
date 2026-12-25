import { X } from "lucide-react";
import { Dialog as Primitive } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** `side` renders a right-hand sheet; otherwise a centred dialog. */
export function Dialog({ open, onClose, title, description, side, children }: {
  open: boolean; onClose: () => void; title: string; description?: string; side?: boolean; children: ReactNode;
}) {
  return (
    <Primitive.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Primitive.Portal>
        <Primitive.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <Primitive.Content
          {...(description ? {} : { "aria-describedby": undefined })}
          className={cn(
            "fixed z-50 flex flex-col border-line bg-panel shadow-2xl",
            side
              ? "inset-y-0 right-0 w-full max-w-xl border-l"
              : "top-1/2 left-1/2 max-h-[90vh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-lg border",
          )}
        >
          <header className="flex items-start justify-between gap-3 border-b border-line px-4 py-3">
            <div>
              <Primitive.Title className="text-sm font-semibold">{title}</Primitive.Title>
              {description && <Primitive.Description className="mt-0.5 text-muted">{description}</Primitive.Description>}
            </div>
            <Primitive.Close className="cursor-pointer rounded p-1 text-muted hover:bg-raised hover:text-fg" aria-label="Close">
              <X className="size-4" />
            </Primitive.Close>
          </header>
          <div className="min-h-0 overflow-y-auto p-4">{children}</div>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}
