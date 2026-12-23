# 0023: A customer list, and permission to send offers

Date: 23 Dec 2026. Status: accepted for the demo; the wording and how long to keep accounts are for the manager.

## Context
Admins want to know who their customers are and who comes back. Sending offers by email or text needs each person's permission first,
and in the UK a business has to be able to show who agreed, when, and to what.

## Decision
- **Only customers with an account are listed.** Guest, till and phone orders aren't matched to a person: nothing proves whose they
  are ([ADR 0015](0015-customer-accounts.md)).
- **Admins only**, reading too. The birthday and allergies are never in the answers: they were given for something else.
- **Searching is a POST**, and the search text isn't in the page's address: names and phone numbers in addresses end up in logs.
- **Totals are added up from the orders**, never stored. They count what the sales report counts: paid and not cancelled.
- **The lists have fixed rules**, sent by the API and shown on the page: regular = 3 orders in 90 days, new = joined in the last 30
  days, not seen lately = ordered before but not in the last 60 days.
- **Email and text are separate permissions.** The boxes start empty, are never needed for an account, and can be changed in the account.
- **The words come from the API** and name the business. The form sends back which version it showed; a yes to old words is refused
  (409), so what is stored is what the customer read. A no always works.
- **Every yes and no is kept** in `offer_consents`: words, time, where, and by whom. `customers` holds how it stands now; both change
  in one transaction.
- **Staff can only stop offers**, for someone who asks. The database refuses a staff yes. It is in the activity log, which stores no
  personal data: the name is looked up, so it goes when the account goes.
- **Deleting an account deletes its permissions too.** We then hold nothing to send offers to, so there is nothing to prove.

## Known limits
- **Nothing is sent yet.** That needs an email or SMS service (approval), an unsubscribe link in every message, and verified emails.
- No export, no staff notes about customers, no own rules for the lists, no merging of two accounts.
- Changing the wording doesn't ask people again.
- Who looked at a customer isn't recorded, only who stopped offers.
