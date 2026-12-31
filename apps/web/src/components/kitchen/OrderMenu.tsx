"use client";

import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import { Messages } from "@/components/ui/Messages";
import { useModal } from "@/components/ui/use-modal";
import { KITCHEN_REPLIES, type NewMessage } from "@/lib/messages";
import type { KitchenOrder } from "@/lib/order-types";
import { NewTime } from "./NewTime";

/** A window over the kitchen's screen. Native modal: traps focus, closes on Escape, and gives the focus back. */
export function KitchenDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useModal();
  const id = useId();
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={(e) => !e.currentTarget.open && onClose()} className="m-auto w-[min(28rem,calc(100%-2rem))] rounded-lg bg-surface p-6 text-ink shadow-raised backdrop:bg-black/60">
      <div className="flex flex-col gap-4">
        <h2 id={id} className="text-2xl font-bold text-ink">
          {title}
        </h2>
        {children}
        <Button size="lg" variant="secondary" fullWidth onClick={() => ref.current?.close()}>
          Close
        </Button>
      </div>
    </dialog>
  );
}

type Props = {
  order: KitchenOrder;
  timeZone: string;
  /** Only the customer's question, whether to cancel. */
  answering: boolean;
  /** What this screen did last with the order: "ready". Null = nothing to take back. */
  undoes: string | null;
  disabled: boolean;
  onUndo: () => void;
  /** The server's time. */
  now: string;
  /** Another time: minutes after the first one. */
  onDelay: (minutes: number) => void;
  onMessage: (message: NewMessage) => Promise<string | null>;
  /** Yes or no to a customer who wants to cancel. */
  onAnswer: (yes: boolean) => void;
  onClose: () => void;
};

/** Everything that isn't the next step of an order, away from the big buttons, so nobody hits it by accident. */
export function OrderMenu({ order, timeZone, answering, undoes, disabled, onUndo, now, onDelay, onMessage, onAnswer, onClose }: Props) {
  const [view, setView] = useState<"menu" | "message" | "time">("menu");
  const cooking = order.status === "placed" || order.status === "accepted" || order.status === "preparing";
  const asked = answering && order.cancelRequest?.declined === false ? order.cancelRequest : null;
  const page = `/staff/orders/${order.id}`;
  const link = buttonClass({ size: "lg", variant: "secondary", fullWidth: true });
  return (
    <KitchenDialog title={`Order ${order.reference}`} onClose={onClose}>
      {asked ? (
        <>
          <p className="break-words text-lg text-ink">The customer wants to cancel: “{asked.reason}”</p>
          <Button size="lg" variant="danger" fullWidth disabled={disabled} onClick={() => onAnswer(true)}>
            Yes, cancel and refund
          </Button>
          <Button size="lg" variant="secondary" fullWidth disabled={disabled} onClick={() => onAnswer(false)}>
            No, keep the order
          </Button>
        </>
      ) : view === "time" && cooking ? (
        <NewTime order={order} now={now} timeZone={timeZone} disabled={disabled} onChoose={onDelay} />
      ) : view === "message" ? (
        <Messages
          messages={order.messages.map((m) => ({ ...m, from: "kitchen" }))}
          me="kitchen"
          otherName="Customer"
          label="Messages to the customer"
          hint="It shows on the customer’s order page. They can’t answer there."
          timeZone={timeZone}
          replies={KITCHEN_REPLIES}
          onSend={onMessage}
        />
      ) : (
        <>
          {undoes && (
            <Button size="lg" variant="secondary" fullWidth disabled={disabled} onClick={onUndo}>
              Undo “{undoes}”
            </Button>
          )}
          {cooking && (
            <Button size="lg" variant="secondary" fullWidth disabled={disabled} onClick={() => setView("time")}>
              Change the time
            </Button>
          )}
          {/* Only an online order has a page where the customer can read it. */}
          {order.channel === "online" && (
            <Button size="lg" variant="secondary" fullWidth disabled={disabled} onClick={() => setView("message")}>
              Message the customer
            </Button>
          )}
          <Link href={page} className={link} onClick={onClose}>
            See the details
          </Link>
          <Link href={`${page}?cancel=1`} className={link} onClick={onClose}>
            Cancel the order…
          </Link>
        </>
      )}
    </KitchenDialog>
  );
}
