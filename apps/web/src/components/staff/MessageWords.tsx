/** A message as a customer would read it. A text message has no subject. */
export function MessageWords({ subject, body }: { subject: string | null; body: string }) {
  return (
    <div className="flex flex-col gap-2 text-ink">
      {subject && <p className="break-words font-semibold">{subject}</p>}
      <p className="whitespace-pre-line break-words">{body}</p>
    </div>
  );
}
