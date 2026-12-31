# 0009: Staff accounts and who may open which kitchen

Date: 22 Dec 2026. Status: accepted for local accounts; to revisit with the sign-in provider (ADR 0003). Managers were added in ADR 0043.

## Context
Only the seed script could create accounts, and any member of staff could open every kitchen of the
business, including its customers' names and phone numbers.

## Decision
- **Admins manage accounts** under Team: add, rename, change role and kitchens, switch off, reset the password.
  Reading the list is for admins too, because names and emails are personal data.
- **Kitchen staff belong to kitchens**, at least one. They see only those kitchens and their orders;
  anything else answers 404, like another business's. **Admins see all**, including new ones.
- **The guard checks it** for every route with a `:locationId`, so a new one is covered without thinking of it.
  Orders are filtered by `ownOrders(auth)`. It is looked up on each request, so changes work at once.
- **Temporary passwords**: the server makes one when an account is created or reset, shows it once and stores
  only its hash. Until the person chooses their own, the API refuses everything else. So an admin never knows
  a password in use, and needs no email service.
- **Switched off, never deleted**, because the order history and audit log name them. Switching off or
  resetting ends every session. Changing your own password ends the others.
- **Never without an admin**: you can't remove your own admin access, and account changes take turns per
  business and check again that the person is still an admin. So two admins can't remove each other at once.
- **The audit log** records the action, role and kitchens; never a password, name or email.

## Consequences
- The migration gives existing kitchen staff all of their business's kitchens, so nobody loses access.
- A new kitchen isn't visible to kitchen staff until an admin adds them to it.

## Known limits
- A forgotten password needs an admin, and an admin's needs another admin. No MFA or emails.
- Temporary passwords don't expire.
- An email can't be changed, and belongs to one business only (ADR 0003). "This email already has an
  account" can therefore tell an admin that another business uses it.
- Menus and brands are visible to all staff of the business.
