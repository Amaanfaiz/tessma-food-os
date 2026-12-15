# Backlog after Phase 1

Ordered by what blocks real use. "Approval" = needs the manager first (cost, account or real data).

## Must be done before any real customer
| # | Item | Why | Approval |
|---|---|---|---|
| 1 | Real payment provider in test mode: payment form, bank checks (3-D Secure), webhook | Payments are simulated (ADR 0005) | Yes |
| 2 | Settle an unfinished payment before allowing a second attempt; clean up orders left unpaid | With a real provider, changing an order mid-payment could charge twice | With 1 |
| 3 | Refuse and cancel an order, with a refund | The kitchen can't say no to a paid order (ADR 0006) | With 1 |
| 4 | Rate limiting on the public endpoints | Anyone can send orders without signing in | With 5 |
| 5 | Hosting, HTTPS, backups, monitoring, secrets management | Runs on one computer only | Yes |
| 6 | Staff sign-in provider with MFA and password reset (ADR 0003) | Accounts can only be created by the seed | Yes |
| 7 | How long to keep names and phone numbers, and deleting them; privacy notice | Personal data is kept forever | Yes |
| 8 | Real menus and allergens, confirmed by the business | All menus are made up | Yes |
| 9 | Independent security and accessibility review | Only self-checked so far | Yes |

## Should come soon
| # | Item | Why |
|---|---|---|
| 10 | Customer's order page updates by itself | It needs a reload to show "Ready to collect" |
| 11 | Undo a wrong tap on the kitchen display | A wrong "Ready" can't be taken back |
| 12 | Sound for new orders | Staff have to look at the screen |
| 13 | Limit the orders per collection time | A busy slot can be overbooked |
| 14 | Automated browser test of the whole journey | API and screens are only checked together by hand |
| 15 | Staff accounts screen, and staff tied to a location | Anyone on the staff can open any kitchen of the business |
| 16 | Holidays, special hours, opening past midnight | One period per weekday only |

## Later (Phase 2 and on)
Customer accounts and order history, delivery, push updates for many kitchen screens, and the modules
listed as out of scope in [the requirements](requirements/phase-1.md).
