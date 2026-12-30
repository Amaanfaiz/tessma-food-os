"use client";

import { useEffect, useRef, useState } from "react";
import { slotTime } from "@/lib/collection-text";
import type { Message, NewMessage } from "@/lib/messages";
import { Button } from "./Button";
import { cx } from "./cx";
import { ErrorState } from "./states";
import { TextField } from "./TextField";

type Props = {
  messages: (Omit<Message, "from"> & { from: string })[];
  /** Which `from` is this side. */
  me: string;
  /** "Your driver" */
  otherName: string;
  /** "Messages with your driver" */
  label: string;
  hint: string;
  timeZone: string;
  replies: string[];
  /** Answers with what went wrong, or null. The page passes the new messages in. */
  onSend: (message: NewMessage) => Promise<string | null>;
};

/** Messages with quick replies, the same for the driver, the customer and the kitchen. New ones are read out by screen readers. */
export function Messages({ messages, me, otherName, label, hint, timeZone, replies, onSend }: Props) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const failed = useRef<NewMessage | null>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages.length]);

  async function send(text: string, isDraft: boolean) {
    if (sending !== null) return;
    setSending(text);
    setProblem(null);
    // It may have arrived although we never heard back: the same key can't put it there twice.
    const message = failed.current?.text === text ? failed.current : { text, key: crypto.randomUUID() };
    const wrong = await onSend(message).catch(() => "No connection. Your message wasn’t sent. Try again.");
    failed.current = wrong ? message : null;
    setProblem(wrong);
    if (!wrong && isDraft) setDraft("");
    setSending(null);
  }

  return (
    <div className="flex flex-col gap-3">
      {/* tabIndex: with a keyboard you can only scroll what has the focus. */}
      <div ref={log} role="log" aria-label={label} tabIndex={0} className="max-h-72 overflow-y-auto rounded-md">
        {messages.length === 0 ? (
          <p className="text-ink-muted">No messages yet.</p>
        ) : (
          <ol className="flex flex-col gap-2">
            {messages.map((m) => (
              <li key={m.id} className={cx("max-w-[85%] rounded-md px-3 py-2 text-ink", m.from === me ? "self-end bg-primary-50" : "self-start border border-border-strong bg-surface")}>
                <p className="text-sm text-ink-muted">
                  {m.from === me ? "You" : otherName} · {slotTime(m.at, timeZone)}
                </p>
                <p className="break-words">{m.text}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
      {problem && <ErrorState title={problem} />}
      <div role="group" aria-label="Quick replies" className="flex flex-wrap gap-2">
        {replies.map((text) => (
          <Button key={text} variant="secondary" disabled={sending !== null} onClick={() => void send(text, false)}>
            {text}
          </Button>
        ))}
      </div>
      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (draft.trim()) void send(draft.trim(), true);
        }}
      >
        <TextField label="Your message" hint={hint} name="message" autoComplete="off" maxLength={300} value={draft} onChange={(event) => setDraft(event.target.value)} />
        <Button type="submit" className="self-start" loading={sending !== null} loadingLabel="Sending…" disabled={!draft.trim()}>
          Send
        </Button>
      </form>
    </div>
  );
}
