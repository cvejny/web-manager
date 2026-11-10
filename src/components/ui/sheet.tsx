"use client";

import * as React from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { XIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Boční panel (detail klienta). Postavený na stejném Dialogu jako modaly. */
function Sheet(props: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root {...props} />;
}

function SheetContent({
  className,
  children,
  side = "right",
  showClose = true,
  expanded = false,
  ...props
}: DialogPrimitive.Popup.Props & { side?: "left" | "right"; showClose?: boolean; expanded?: boolean }) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/20 dark:bg-black/50 duration-150 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
      <DialogPrimitive.Popup
        className={cn(
          "fixed inset-y-0 z-50 flex w-full flex-col border-border bg-background shadow-pop outline-none duration-200 data-open:animate-in data-closed:animate-out",
          expanded
            ? "inset-x-0 mx-auto max-w-6xl border data-open:fade-in-0 data-open:zoom-in-98 data-closed:fade-out-0 sm:inset-4 sm:rounded-2xl lg:inset-y-8"
            : side === "right"
            ? "right-0 max-w-[560px] border-l data-open:slide-in-from-right data-closed:slide-out-to-right sm:inset-y-2 sm:right-2 sm:rounded-xl sm:border"
            : "left-0 max-w-[280px] border-r data-open:slide-in-from-left data-closed:slide-out-to-left",
          className
        )}
        {...props}
      >
        {children}
        {showClose ? <DialogPrimitive.Close
          className="absolute top-3 right-3 inline-flex size-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          aria-label="Zavřít"
        >
          <XIcon className="size-4" />
        </DialogPrimitive.Close> : null}
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  );
}

function SheetTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return <DialogPrimitive.Title className={cn("text-lg font-semibold tracking-tight", className)} {...props} />;
}

export { Sheet, SheetContent, SheetTitle };
