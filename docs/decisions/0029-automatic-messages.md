# 0029: Automatic marketing messages, prepared but not sent

Date: 28 Dec 2026. Status: accepted for the demo; the days, words and discounts are for the manager to confirm.

## Context
The blueprint puts marketing and keeping customers first (FOS-010, FOS-027). Permission for offers is already collected
([ADR 0023](0023-customer-list-and-offers.md)), but there is no email or text provider, and choosing one needs approval.

## Decision
- **Three messages**: welcome, birthday, and "we miss you". Admins switch each on or off and set when it goes, its words and an
  optional discount code. All start switched off.
- **Everything up to sending is real; nothing is sent.** Messages are written to `marketing_messages`, word for word, and admins can
  read them. There is no "sent" state, so nothing can look sent.
- **Only people who said yes**: by email if they allow it, otherwise by text if they gave a number. Never both.
- **One message per occasion**: one welcome ever, one birthday in 340 days (whatever date is in the account), one "we miss you"
  for each absence. The database refuses a second one, and only one run per shop happens at a time.
- **At most one message in 7 days**, except for a birthday, which can't wait. When there are two reasons the birthday goes first.
- **Switching on never writes to everyone who ever joined**: a welcome is at most 7 days late, and people who left over a year ago
  are left alone.
- **Every message ends with how to stop them.** Admins can't leave that out.
- **Words are checked when saved.** Only `{name}`, `{business}`, `{code}` and, for a birthday, `{percent}` are filled in.
- **A broken promise is held back**: if the code isn't running, or there is no birthday offer, nothing is prepared and the page says why.
- **Birthdays stay private** (ADR 0023): birthday messages are listed without the name or the words.
- **A timer in the API** prepares messages every 15 minutes. No new dependency. `main.ts` starts it, so tests decide when it runs.
  An admin can also press "Prepare now", which is in the activity log.
- Deleting an account deletes its messages.

## Before anything is really sent
- A provider (approval), verified email addresses, and an unsubscribe link that works without signing in.
- **Don't send what is already in the table**: those messages are old. Start with the ones prepared after that day.
- Check the permission again at the moment of sending, send only at decent hours, and record failures.
- The wording checked by someone who knows the UK rules (PECR and UK GDPR).

## Known limits
- The rules of a discount code (minimum spend, last day) aren't added to the message; the admin has to write them.
- A code is the same for everyone and can be shared.
- Saying no after a message was prepared leaves it in the list.
- Prepared messages are kept until the account is deleted; how long to keep them belongs to backlog 7.
- No single campaigns, and no figures on whether a message worked.
