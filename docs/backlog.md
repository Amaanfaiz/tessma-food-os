# Backlog after Phase 1

Ordered by what blocks real use. "Approval" = needs the manager first (cost, account or real data).

## Must be done before any real customer
| # | Item | Why | Approval |
|---|---|---|---|
| 1 | Real payment provider in test mode: payment form, bank checks (3-D Secure), webhook | Payments are simulated (ADR 0005) | Yes |
| 2 | Settle an unfinished payment before allowing a second attempt; clean up orders left unpaid | With a real provider, changing an order mid-payment could charge twice | With 1 |
| 3 | Real refunds: confirmed by webhook, one dish only, after collection, a list of refunds that failed (ADR 0017) | Cancelling works, but the refund is simulated | With 1 |
| 4 | Rate limiting on the public endpoints | Anyone can send orders without signing in | With 5 |
| 5 | Hosting, HTTPS, backups, monitoring, secrets management | Runs on one computer only | Yes |
| 6 | Staff sign-in provider with MFA and self-service password reset (ADR 0003, 0009) | Passwords only; an admin has to reset a forgotten one | Yes |
| 7 | How long to keep names, phone numbers, addresses, allergies and unused accounts, and deleting them; privacy notice; wording of the permission for offers (ADR 0023) | Personal data is kept forever | Yes |
| 8 | Real menus and allergens, confirmed by the business | All menus are made up | Yes |
| 9 | Independent security and accessibility review | Only self-checked so far | Yes |

## Should come soon
| # | Item | Why |
|---|---|---|
| 16 | Opening past midnight, and more than one period per day | One period per day only |
| 17 | Sales report: profit per brand, refunds, own date range, download as a file (ADR 0010) | Sales only, for four fixed periods |
| 18 | Catering: send quotes and tell staff about enquiries and answers, take the deposit, contract, own prices per quote, reserve the kitchen (ADR 0011, 0024) | Staff send the link by hand and look for answers; needs an email or SMS service and a payment provider |
| 19 | More kinds of offers: automatic, per brand, dish, kitchen or time of day; approval for big discounts (ADR 0012) | Only codes for the whole basket, and any admin can create them |
| 20 | Feedback: tell staff about a low rating, reply to the customer, ratings over time (ADR 0013) | Admins have to look for it |
| 21 | Customer accounts: verify the email, reset a forgotten password (ADR 0015) | Needs an email or SMS service, so approval first |
| 22 | Loyalty: messages by email or phone, points that expire, correcting points by hand, points still owed in total (ADR 0016) | Works on the site only, and the manager hasn't confirmed the numbers |
| 23 | Really sending the automatic messages and offers, with an unsubscribe link; a test message to yourself; choosing who gets an offer; push notifications; codes for some days of the week; own rules for the customer lists (ADR 0023, 0029, 0038) | Messages are prepared, nothing is sent; needs an email or SMS service, so approval first |
| 25 | Tables: split bills, moving guests, bookings, tips, ordering by QR code, a waiter role (ADR 0028) | One bill per table, paid at once; kitchen staff accounts do the waiting |
| 24 | Phone notifications for messages between customer and driver; delete messages after a set time (ADR 0025) | Messages are only seen while the page is open; push needs approval, the time is for the manager |

## Later (Phase 2 and on)
Delivery tracking and a map (areas, delivery at checkout and drivers are done, ADR 0018 to 0020), push updates for many kitchen screens, and the modules
listed as out of scope in [the requirements](requirements/phase-1.md).
