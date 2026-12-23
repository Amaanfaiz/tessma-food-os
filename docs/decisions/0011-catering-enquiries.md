# 0011: Catering enquiries

Date: 22 Dec 2026. Status: accepted.

## Context
Catering starts with a conversation, not a basket: the date, the place, the number of guests, dietary needs.
The blueprint's catering pipeline has ten steps. This is the first two (enquiry and requirements) and a simple
way to follow up. Quotes came later ([ADR 0024](0024-catering-quotes.md)).

## Decision
- **An enquiry isn't an order.** It has no price, reserves nothing and takes no payment. The page says so.
- **It goes to the business, not to one kitchen or brand.** Which kitchen cooks is decided when quoting.
- **The customer doesn't sign in, and gets only a reference back.** No page shows an enquiry to the public, so
  nobody can look up someone else's details.
- **Safe to send twice**: the form has a key, as at checkout. Changing the form makes a new key.
- **Every follow-up is added, never overwritten**: a status, a note or both, with who and when. Two people
  working at once can't lose each other's notes. The statuses are New, Contacted, Going ahead, Not going ahead.
- **Admins only**, reading too: it is a list of names, phone numbers and email addresses. The audit log records
  that a note was added, not what it says.
- The event may be today at the earliest, by the kitchen's clock. How much notice catering needs is a business
  rule we don't have yet.

## Known limits
- Nobody is told about a new enquiry: staff have to look. That needs an email or SMS provider.
- Anyone can send the form, so it needs rate limiting before it is public (backlog 4).
- How long to keep these details isn't decided (backlog 7).
- Every shop offers catering; there is no switch for it yet.
