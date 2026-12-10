import type { CSSProperties, ReactNode } from "react";
import { brandThemeVars } from "@/lib/color";

/**
 * Everything inside uses this brand's accent (`bg-accent`, `text-on-accent`, Button variant="accent").
 * Use `as="span"` inside phrasing content such as labels.
 */
export function BrandTheme({
  color,
  children,
  className,
  as: Tag = "div",
}: {
  color?: string | null;
  children: ReactNode;
  className?: string;
  as?: "div" | "span";
}) {
  return (
    <Tag style={brandThemeVars(color) as CSSProperties} className={className}>
      {children}
    </Tag>
  );
}
