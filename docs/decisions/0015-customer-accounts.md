# 0015: Customer accounts

Date: 22 Dec 2026. Status: accepted for the demo; how real customers sign in is for the manager to decide.

## Context
Points, birthday offers and "every fifth order" need to know who is ordering. Until now everyone was a guest.

## Decision
- **One website, separate doors.** Customers sign in at `/account`, staff at `/staff`. They share the database but
  nothing else: own tables (`customers`, `customer_sessions`), own cookie, own guard. A customer's token opens no
  staff route, and a staff token opens no customer account.
- **Guests can still order.** An account is an offer, never a condition.
- **Passwords, tokens and the limit on wrong passwords work as for staff** ([ADR 0003](0003-staff-sign-in.md)).
  Sessions last 30 days.
- **An account belongs to one business** (tenant): the same email can have another account at another business.
- **Only orders made while signed in are in the account.** Guest orders are never added by matching a name, phone or
  email, because none of those is verified: anyone could claim someone else's orders.
- **As little personal data as possible.** Phone and birthday are optional, and the birthday has no year.
- **People can delete their account** themselves, with their password. Past orders stay for the kitchen's records,
  with the name and phone given for them, but are no longer linked to anyone's account.
- Customers' own changes aren't in the staff activity log, which is about staff.

## Known limits
- **Emails aren't verified** and a forgotten password can't be reset: both need an email or SMS service (approval).
  So accounts are for made-up people only until then.
- Signing up tells you that an email already has an account. Avoiding that also needs email.
- If a session ends while someone is at the checkout, the order goes through as a guest order.
- A birthday can be changed at any time. A birthday offer must allow for that, for example once a year.
- Permission for offers came later: [ADR 0023](0023-customer-list-and-offers.md).
- How long to keep unused accounts isn't decided (backlog 7).
