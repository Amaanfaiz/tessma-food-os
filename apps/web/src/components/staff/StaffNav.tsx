"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/components/ui/cx";
import { isCurrent, type NavGroup, type NavLink } from "@/lib/staff-nav";

/** Everything here reads the address, so render it inside <Suspense>. */
function Item({ link: { href, label }, className, onClick }: { link: NavLink; className?: string; onClick?: () => void }) {
  const current = isCurrent(href, usePathname());
  return (
    <li>
      <Link
        href={href}
        onClick={onClick}
        aria-current={current ? "page" : undefined}
        className={cx("flex min-h-11 items-center rounded-md px-3 font-semibold", className, current ? "bg-primary-50 text-primary-700" : "text-ink hover:bg-canvas")}
      >
        {label}
      </Link>
    </li>
  );
}

/** Kitchen staff and drivers: their few links in one row. */
export function RowNav({ links }: { links: NavLink[] }) {
  return (
    <nav aria-label="Staff">
      <ul className="flex flex-wrap gap-1">
        {links.map((link) => (
          <Item key={link.href} link={link} />
        ))}
      </ul>
    </nav>
  );
}

function Groups({ groups, className, linkClass, onChoose }: { groups: NavGroup[]; className: string; linkClass?: string; onChoose?: () => void }) {
  return (
    <nav aria-label="Staff" className={className}>
      {groups.map(({ title, links }) => (
        <div key={title ?? ""} className="break-inside-avoid">
          {title && <p className="px-3 pb-1 text-sm text-ink-muted">{title}</p>}
          <ul aria-label={title ?? undefined}>
            {links.map((link) => (
              <Item key={link.href} link={link} className={linkClass} onClick={onChoose} />
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** Admins and managers on a wide screen: every page one click away, down the side. */
export function SideNav({ groups }: { groups: NavGroup[] }) {
  return (
    <aside className="hidden w-60 shrink-0 border-r border-border bg-surface xl:block">
      {/* Lower rows with a mouse, so every page fits on a laptop screen. Touch screens keep the 44 px ones. */}
      <Groups groups={groups} className="sticky top-0 flex max-h-dvh flex-col gap-3 overflow-y-auto p-3" linkClass="pointer-fine:min-h-8" />
    </aside>
  );
}

/** Admins and managers on anything smaller: the same groups behind a button. */
export function MenuNav({ groups }: { groups: NavGroup[] }) {
  const [open, setOpen] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.querySelector("button")?.focus();
    };
    const onPress = (event: PointerEvent) => {
      if (!area.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPress);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPress);
    };
  }, [open]);

  return (
    <div ref={area} className="xl:hidden">
      <div ref={button}>
        <Button variant="secondary" aria-expanded={open} aria-controls="staff-menu" onClick={() => setOpen(!open)}>
          {open ? "Close menu" : "Menu"}
        </Button>
      </div>
      <div id="staff-menu" hidden={!open} className="absolute inset-x-0 top-full z-20 max-h-[75dvh] overflow-y-auto border-b border-border bg-surface shadow-raised">
        <Groups groups={groups} className="mx-auto max-w-5xl columns-2 gap-4 space-y-4 p-4 sm:columns-3" onChoose={() => setOpen(false)} />
      </div>
    </div>
  );
}
