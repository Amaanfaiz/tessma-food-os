import type { CSSProperties, ReactNode } from "react";
import { brandThemeVars } from "@/lib/color";

/** Everything inside uses this brand's accent (`bg-accent`, `text-on-accent`, Button variant="accent"). */
export function BrandTheme({ color, children, className }: { color?: string | null; children: ReactNode; className?: string }) {
  return (
    <div style={brandThemeVars(color) as CSSProperties} className={className}>
      {children}
    </div>
  );
}
