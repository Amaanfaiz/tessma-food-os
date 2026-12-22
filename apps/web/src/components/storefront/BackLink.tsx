import Link from "next/link";
import { Icon } from "@/components/ui/Icon";

/** The way back, at the top of a page. */
export function BackLink({ href, children }: { href: string; children: string }) {
  return (
    <Link
      href={href}
      className="-ml-2 inline-flex min-h-11 items-center gap-1.5 self-start rounded-md px-2 font-semibold text-primary-700 hover:bg-primary-50"
    >
      <Icon name="arrow-left" />
      {children}
    </Link>
  );
}
