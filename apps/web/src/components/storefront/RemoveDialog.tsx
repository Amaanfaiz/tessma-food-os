"use client";

import { useEffect, useId, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { itemKey, type BasketItem } from "@/lib/basket";

const describe = (line: BasketItem) => [...line.optionNames, line.note && `“${line.note}”`].filter(Boolean).join(", ") || "No extras";

/** Asks before the last one of a dish leaves the basket, or which one goes when they were chosen differently. */
export function RemoveDialog({ name, lines, onClose, onRemove }: { name: string; lines: BasketItem[]; onClose: () => void; onRemove: (line: BasketItem) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const single = lines.length === 1;

  // Native modal: traps focus, closes on Escape, returns focus to the "−" button.
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      onClose={onClose}
      className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-lg bg-surface p-6 text-ink shadow-raised backdrop:bg-black/60"
    >
      <h2 id={`${id}-title`} className="text-2xl font-bold text-ink">
        {single ? "Remove this item?" : "Which one do you want to remove?"}
      </h2>
      <p id={`${id}-text`} className="mt-2 text-pretty text-ink-muted">
        {single ? `${name} will be taken out of your basket.` : `You chose ${name} in different ways. One is taken out of your basket.`}
      </p>
      {!single && (
        <ul className="mt-4 flex flex-col gap-2">
          {lines.map((line) => (
            <li key={itemKey(line)}>
              <button
                type="button"
                onClick={() => onRemove(line)}
                className="flex min-h-12 w-full items-center gap-3 rounded-md border border-border-strong px-4 py-2 text-left font-medium text-ink hover:bg-canvas"
              >
                <span className="tabular-nums">{line.quantity} ×</span>
                <span className="min-w-0 wrap-anywhere">{describe(line)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        <Button variant="secondary" className="flex-1 whitespace-nowrap" onClick={() => ref.current?.close()}>
          {single ? "No, keep it" : "Keep them all"}
        </Button>
        {single && (
          <Button variant="danger" className="flex-1 whitespace-nowrap" onClick={() => onRemove(lines[0])}>
            Yes, remove
          </Button>
        )}
      </div>
    </dialog>
  );
}
