# 0031: Clear choices, allergens per option, and cutlery

Date: 29 Dec 2026. Status: accepted for the demo.

## Context
A combo asked "Choose a size" without saying of what, and never asked about spice or dips. Many dishes asked nothing.
A dip could not say that it contains egg. Nobody could ask for cutlery or napkins.

## Decision
- **A question names the part it is about** ("How big is the biryani?", "How hot are the wings?"), and **an answer makes sense
  by itself** ("Large biryani", "Hot wings"), because the kitchen ticket prints only the answers.
- **An option has its own allergens**, shown under it where it is chosen. The rule for dishes applies: an admin who changes the
  list confirms it was checked against the recipe. The dish's own list stays what the dish contains without options.
- **"Anything to leave out" doesn't change the allergens shown.** Leaving something out is a wish, not a promise.
- **Cutlery and napkins are asked for at the checkout, once per order**, free, and off unless asked for: it saves waste and cost.
  The kitchen sees "Pack: 2 cutlery sets and napkins". The text says wooden, because businesses in England may not
  supply single-use plastic cutlery, and wood is allowed ([GOV.UK](https://www.gov.uk/guidance/single-use-plastics-bans-and-restrictions)).
- **A side with only optional questions can still be suggested** with another dish; it is added without extras.

## Known limits
- An order line keeps the names of the options, not their allergens. The allergy box at the checkout is what the kitchen reads.
- One price for all kitchens; each option is on or off, not counted ("2 × ketchup" isn't possible).
- Cutlery is not on till, phone or table orders.
- That guidance is for England only; check the rules for Scotland, Wales and Northern Ireland before opening there.
