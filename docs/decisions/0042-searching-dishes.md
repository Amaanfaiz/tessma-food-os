# 0042: Searching and filtering dishes

Status: accepted, 31 December 2026 (US-04-003)

## Context
A kitchen sells more than a hundred dishes from several brands, and the same thing (fries, cola, a shake) from more than one of
them. Amaan wants the search on the kitchen's page and on each brand's page, with the filters people know from other food apps.

## Decision
- **Search on both pages.** On the kitchen's page it finds dishes of every brand; a result opens the dish on its menu. On a
  brand's page the results go straight into the basket, and one tap searches the other brands too.
- **In the browser, over menus that are public anyway.** The kitchen's page carries a short version of each dish, so results
  appear with every letter. Another service or a database search would be slower to use and one more thing to run. Think again
  if a kitchen gets more than about 500 dishes.
- **Words:** every word must match the start of a word in the dish's name, brand, section or description. A few words mean the
  same (chips and fries). Only if nothing matches are small spelling mistakes forgiven ("biriyani").
- **Diets and spice are confirmed by an admin** per dish: `products.diets` (vegetarian, vegan, halal) and `products.spice` (each
  level it can be ordered at). **Empty means "not confirmed"**: such a dish never appears under that filter. The server and the
  database refuse a diet that contradicts the allergens, and a vegan dish is stored as vegetarian too.
- **Leaving out an allergen** uses the confirmed allergens, with those that every answer to a required question has. If only some
  choices contain it, the dish is shown with a warning. The page says that traces are possible: this is no promise to somebody
  with an allergy. For the same reason there is no "gluten-free" filter: in UK law that is a promise about the amount.
- **Price, spice and order** are in the filter window. A filter that can't find anything at this kitchen isn't shown.
- The search is **in the address**, so Back and a shared link show the same dishes.
- **Nothing found:** what people ordered most here in the last 30 days (`GET .../popular`, ids only), within the food filters.

## Known limits
- No filter for ratings (they are about an order, not a dish), offers or delivery time (all brands here share one kitchen).
- Diets are about the dish as served. An extra like bacon doesn't take the word away.
- The diets of the example dishes are made up, like the dishes.
