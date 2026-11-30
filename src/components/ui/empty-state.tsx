import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/** Shared factual empty state. Do not imply absence of data means zero progress. */
export type EmptyStateProps = {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
  className?: string;
};

export function EmptyState({ title, description, action, icon, className }: EmptyStateProps) {
  return (
    <section
      role="status"
      className={cn("flex flex-col items-start gap-3 rounded-lg border border-border bg-card p-6 text-foreground", className)}
    >
      {icon ? <div aria-hidden="true" className="text-[color:var(--pathy-color-blue-deep)]">{icon}</div> : null}
      <div className="space-y-1.5">
        <h3 className="text-base font-medium leading-snug">{title}</h3>
        {description ? <p className="max-w-[52ch] text-sm leading-relaxed text-muted-foreground">{description}</p> : null}
      </div>
      {action ? <div className="pt-1">{action}</div> : null}
    </section>
  );
}
