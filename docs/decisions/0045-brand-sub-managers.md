# 0045: A sub-manager for one brand in one kitchen

Date: 31 Dec 2026. Status: accepted. Third and last step for US-02-004, after [0043](0043-kitchen-managers.md) and [0044](0044-dishes-per-kitchen.md).

## Context
Several brands cook in one kitchen, and its manager can't follow the stock and the sales of each. Someone should
be able to look after one brand there, without seeing the rest of the business.

## Decision
- **A new role, `brand_manager`, for exactly one brand in exactly one kitchen.** The brand has to trade there. A
  database check keeps the brand to this role: always one, and none on any other account.
- **They have two things:** marking their brand's dishes sold out in that kitchen, and seeing what the brand sold
  there. They see prices but can't ask for new ones: that stays with the kitchen's manager (decided 31 Dec).
- **Closed by default, like drivers:** every route refuses them unless `@Roles` names them. A test walks through
  all staff routes and expects exactly three to be open, so a new route is closed until somebody decides otherwise.
- **Another brand or kitchen answers 404,** as if it didn't exist.
- **Their sales count only their brand's dishes**, after that brand's share of discounts and with its own VAT.
  Order totals, delivery fees and other brands are in none of the figures.
- **An admin or the manager of that kitchen makes the account.** A manager can only choose their own kitchens.
- **On the site** they have two links, and every other staff page leads back to theirs.

## Known limits
- One brand and one kitchen per account. Someone with two brands needs two accounts, or to be the kitchen's manager.
- They don't see orders, ratings or what needs attention.
- If the brand stops trading in that kitchen, the account stays and shows no dishes, only past sales.
- The VAT in their sales is worked out per dish line, so it can differ by a penny from the order's own.
