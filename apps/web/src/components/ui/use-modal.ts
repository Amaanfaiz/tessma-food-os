"use client";

import { useEffect, useRef } from "react";

/**
 * For a native modal `<dialog>` that is open as long as it is on the page: it traps the focus, closes on Escape and gives the
 * focus back. Next.js keeps a page that was left, hidden; a modal still open there would block every tap on the next page
 * (after a link in it, or the phone's Back button), so it closes when it is hidden.
 */
export function useModal() {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);
  return ref;
}
