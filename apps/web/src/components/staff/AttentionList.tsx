import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { attentionSections, type AttentionGroup } from "@/lib/attention";

/** What somebody has to do now, most urgent first. A line goes when its problem is solved. */
export function AttentionList({ groups }: { groups: AttentionGroup[] }) {
  const total = groups.reduce((n, g) => n + g.count, 0);
  return (
    <section aria-labelledby="attention-heading" className="flex flex-col gap-3">
      <h2 id="attention-heading" className="text-xl font-bold text-ink">
        Needs attention{total > 0 && ` (${total})`}
      </h2>
      {total === 0 ? (
        <p className="rounded-lg bg-success-50 p-4 font-semibold text-success-700">Nothing is waiting for you.</p>
      ) : (
        <Card>
          <ul className="divide-y divide-border">
            {attentionSections(groups).flatMap(({ lines, more }) => [
              ...lines.map((l) => (
                <li key={l.key} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:gap-4">
                  <span className="sm:w-36 sm:shrink-0">
                    <Badge tone={l.tone}>{l.label}</Badge>
                  </span>
                  <Link href={l.href} className="font-semibold whitespace-nowrap text-primary-700 underline">
                    {l.title}
                  </Link>
                  <span className="text-ink">{l.detail}</span>
                </li>
              )),
              more && (
                <li key={`more-${more.label}`} className="py-3 last:pb-0">
                  <Link href={more.href} className="font-semibold text-primary-700 underline">
                    {more.count} more: {more.label.toLowerCase()}
                  </Link>
                </li>
              ),
            ])}
          </ul>
        </Card>
      )}
    </section>
  );
}
