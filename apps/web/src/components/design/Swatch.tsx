import { contrastRatio, readableTextOn } from "@/lib/color";

/** A colour token with its value and the contrast of readable text on it. */
export function Swatch({ name, hex }: { name: string; hex: string }) {
  const text = readableTextOn(hex);
  return (
    <li className="overflow-hidden rounded-md border border-border bg-surface">
      <div className="flex h-16 items-end p-2 text-sm font-semibold" style={{ background: hex, color: text }}>
        Aa {contrastRatio(hex, text).toFixed(1)}:1
      </div>
      <div className="p-2 text-sm">
        <p className="font-medium text-ink">{name}</p>
        <p className="font-mono text-ink-muted">{hex}</p>
      </div>
    </li>
  );
}
