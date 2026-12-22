import type { ReactNode } from "react";
import { Card } from "@/components/ui/Card";
import { Icon, type IconName } from "@/components/ui/Icon";

/** Nothing here yet, in the customer look: an icon, what is going on, and what to do. */
export function EmptyCard({ icon, title, children }: { icon: IconName; title: string; children?: ReactNode }) {
  return (
    <Card className="flex flex-col items-start gap-2 p-6">
      <span className="mb-1 inline-flex size-12 items-center justify-center rounded-full bg-primary-50 text-primary-600">
        <Icon name={icon} className="size-6" />
      </span>
      <h2 className="text-2xl font-bold text-balance text-ink">{title}</h2>
      {children && <p className="text-pretty text-ink-muted">{children}</p>}
    </Card>
  );
}
