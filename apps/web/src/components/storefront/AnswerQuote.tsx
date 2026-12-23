"use client";

import { useActionState, useState } from "react";
import { answerQuoteAction } from "@/app/catering/quote/[token]/actions";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormAlert";
import { initialFormState } from "@/lib/forms";

/** Accept or decline. Asked twice, because an answer can't be changed. */
export function AnswerQuote({ token, total }: { token: string; total: string }) {
  const [state, action, pending] = useActionState(answerQuoteAction.bind(null, token), initialFormState);
  const [choice, setChoice] = useState<"accepted" | "declined" | null>(null);
  if (!choice) {
    return (
      <div className="flex flex-col gap-3">
        <Button size="lg" fullWidth onClick={() => setChoice("accepted")}>
          Accept this quote…
        </Button>
        <Button size="lg" variant="secondary" fullWidth onClick={() => setChoice("declined")}>
          Decline…
        </Button>
      </div>
    );
  }
  const yes = choice === "accepted";
  return (
    <form action={action} className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-6">
      <h2 className="text-xl font-bold text-ink">{yes ? `Accept the quote of ${total}?` : "Decline this quote?"}</h2>
      <p className="text-ink">
        {yes ? "You pay nothing now. We’ll get in touch about the deposit and the details." : "If you would like something different, tell the person who sent you the link. They can make a new quote."}{" "}
        You can’t change your answer here.
      </p>
      <FormAlert state={state} />
      <input type="hidden" name="answer" value={choice} />
      <Button type="submit" size="lg" variant={yes ? "primary" : "danger"} fullWidth loading={pending} loadingLabel="Saving…">
        {yes ? "Yes, accept" : "Yes, decline"}
      </Button>
      <Button size="lg" variant="secondary" fullWidth disabled={pending} onClick={() => setChoice(null)}>
        Go back
      </Button>
    </form>
  );
}
