import * as React from "react";
import { cn } from "@/lib/utils";
import { IconChip, type ChipTone } from "@/components/ui/bits";

export function PageHeader({
  title,
  description,
  actions,
  children,
  icon,
  tone = "brand",
  className,
}: {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  /** Barevná ikona sekce (stejná jako v navigaci). */
  icon?: React.ReactNode;
  tone?: ChipTone;
  className?: string;
}) {
  return (
    <header className={cn("px-4 pt-6 pb-4 sm:px-6 lg:px-8 lg:pt-8", className)}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {icon ? (
            <IconChip tone={tone} className="animate-pop size-10 rounded-xl [&_svg]:size-5">
              {icon}
            </IconChip>
          ) : null}
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px] sm:leading-9">{title}</h1>
            {description ? <p className="mt-0.5 text-sm text-muted-foreground">{description}</p> : null}
          </div>
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children ? <div className="mt-4">{children}</div> : null}
    </header>
  );
}

export function PageBody({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("px-4 pb-10 sm:px-6 lg:px-8", className)} {...props} />;
}
