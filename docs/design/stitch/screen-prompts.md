# Google Stitch: screen prompts

How to design the Tessma Food OS screens in [Google Stitch](https://stitch.withgoogle.com).
The design rules are in [DESIGN.md](DESIGN.md), in
[Google's format](https://github.com/google-labs-code/design.md).

**Status, 23 December 2026:** Look A is chosen. Customer screens 1 to 7 and the sign-in screens 16 to 18
(direction 1, "Deep Teal") are approved and saved in [export](export/). The other loyalty and staff screens are
still to do. Next: the menu pages with drawn food, 19 to 23.

## Before you start

- Use only the made-up names and prices below. No real brands, menus, customers or logos.
- Never upload the project's requirements document or any other internal document.
- The menus in Stitch change often. If a step looks different, look for the closest option.

## Steps

1. Create a new project in Stitch and import `DESIGN.md` as its design system. If you can't find an
   import option, paste the whole file as your first message with "Use this design system".
2. Run **prompt 1**. It gives three looks for the same screen. **Pick one, ideally with your manager.**
3. Run the other prompts **one at a time**, in the same project, so they keep the chosen look.
4. Check each screen against the checklist at the end. Fix one thing per message.
5. Export every screen: a picture and the code. Export the project's `DESIGN.md` too, because the
   chosen look will have changed it.
6. Save them in `docs/design/stitch/export/`, named like the prompts (`02-kitchens.png`,
   `02-kitchens.html`).
7. Get the designs approved before anything is built.

## Example content used in every prompt

| | |
|---|---|
| Kitchens | Sample Street Kitchen, 1 Sample Street, Testford · Mill Lane Kitchen, 2 Mill Lane, Testford |
| Brands | Patty Parade (burgers, red) · Cluck Harbour (chicken, yellow) · Slow Pot Club (stews, blue) |
| Order | 1 × Double Stack Burger, Large £10.50 · 2 × Sea Salt Fries £7.00 · 1 × Chickpea Stew £9.00 |
| Total | £26.50, including VAT of £4.42 |
| Customer | Sam Example, 07700 900123 |

## Customer screens (phone, 390 px wide)

### 1. Choose the look: brand menu

```text
Design the menu screen of a food ordering website, for a phone 390 px wide. One kitchen cooks for three brands: Patty Parade (burgers, red), Cluck Harbour (chicken, yellow) and Slow Pot Club (stews, blue). Patty Parade is open.

From top to bottom:
- A link back to "Sample Street Kitchen"
- Tabs for the three brands, each in its own colour, with Patty Parade selected
- A banner in Patty Parade's colour with its name and "Smashed, stacked and served hot"
- Buttons that jump to the sections: Burgers, Sides, Drinks
- Dish cards. Each has a photo, name, one-line description, allergens in words, price and an "Add" button:
  Double Stack Burger £8.50, contains gluten, milk, mustard
  Mushroom Melt £7.50, contains gluten, milk, shown without a photo
  Sea Salt Fries £3.50, no allergens declared
  Onion Rings £4.00, contains gluten, marked "Sold out" with no Add button
- A bar fixed to the bottom: "View basket · 4 items" and "£26.50"

Give me three clearly different visual directions for this same screen:
A) warm and appetising, B) bold and energetic, C) calm and premium.
You may change the typeface, the primary colour, corner roundness and card layout. Keep the content, the text contrast, the 44 px touch targets and each brand having its own colour.
```

### 2. Choose a kitchen

```text
Using the same look, design the first screen: choose a kitchen. Phone, 390 px wide.
Heading "Tessma Demo Foods", text "Choose a kitchen to see what it's cooking."
Two cards, each one large link: "Sample Street Kitchen, 1 Sample Street, Testford" and "Mill Lane Kitchen, 2 Mill Lane, Testford". Each card lists its brands in small text: Patty Parade, Cluck Harbour, Slow Pot Club.
Also show the empty version: "No kitchens are open for orders right now. Please check back later."
```

### 3. Choose a brand

```text
Using the same look, design the screen for one kitchen. Phone, 390 px wide.
A link back to "All kitchens", the heading "Sample Street Kitchen" and its address.
Three large brand cards, each in its own colour and with its own personality, but the same layout: Patty Parade "Smashed, stacked and served hot", Cluck Harbour "Crispy chicken, big flavour", Slow Pot Club "Slow-cooked stews and rice".
One line explains that dishes from every brand can go in one basket and are collected together.
A bar fixed to the bottom: "View basket · 4 items" and "£26.50".
```

### 4. Choose options for a dish

```text
Using the same look, design the dialog that opens after pressing "Add" on Double Stack Burger. Phone, 390 px wide, over the dimmed menu.
Show the brand name, dish name, description, allergens (gluten, milk, mustard) and a close button.
Group 1: "Choose a size (Required: pick 1)", with Regular selected and Large +£2.00.
Group 2: "Extras (Optional: up to 3)" with checkboxes: Extra cheese +£1.00, Pickles, Crispy onions +£0.50.
At the bottom: a quantity control with minus and plus, and a button in the brand's colour, "Add 1 · £8.50".
Also show the error version, where a required choice is missing and a message in words sits under that group.
```

### 5. Basket

```text
Using the same look, design the basket. Phone, 390 px wide.
Heading "Your basket" and a link back to "Sample Street Kitchen".
Items are grouped by brand, each group marked with its brand's colour:
Patty Parade: Double Stack Burger, Large, £10.50 and 2 Sea Salt Fries, £7.00
Slow Pot Club: Chickpea Stew, £9.00
Each item has a minus and plus quantity control and a "Remove" button.
Then "Total £26.50", "Includes VAT of £4.42. Collection only." and the button "Go to checkout".
Also show two more versions: one item is sold out, with a message in words and no checkout button until it is removed; and the empty basket.
```

### 6. Checkout

```text
Using the same look, design a guest checkout on one page. Phone, 390 px wide. No account is needed.
Your details: Name, Phone number with the hint "The kitchen only uses it if there's a problem with your order.", and "Collect from Sample Street Kitchen" with a list of times, showing Today, 18:30.
Test payment: "No card and no money: choose what the payment should do." with two choices, "Approve the payment" (selected) and "Decline the payment". Do not design a card form.
Your order: a short summary and "Total £26.50".
Button: "Place order · £26.50".
Also show the version where the phone number is missing, with the error in words by the field, and the version where the payment was declined: "Your basket is still here. You can try again."
```

### 7. Follow your order

```text
Using the same look, design the page a customer sees after ordering. Phone, 390 px wide. It updates by itself.
Show progress through four steps with words, not just colour: Order placed, Order accepted, Being prepared, Ready to collect. The current one is "Being prepared: the kitchen is cooking your order."
The most important thing is the collection code, very large: "Say this code when you collect: 4F7A2C".
Then "Collect at 18:30, Today" with the kitchen's address, the list of dishes with their brand, and the total £26.50.
Also show the "Ready to collect" version, which should be obvious at a glance, and the version where updates have stopped: "We can't check for updates right now, so this may be out of date. Trying again…"
```

## Loyalty screens (phone) - draft

The rules are **not decided yet**. The numbers below are examples, so the screens can be discussed. In the
app each business will set its own.

### 8. Join and earn

```text
Using the same look, design how a customer joins the loyalty scheme. Phone, 390 px wide. Show three parts:
1) A small, optional section in the checkout: "Collect points with this order", "You'd earn 26 points" and a checkbox, not ticked, "Join with my phone number". A separate checkbox, also not ticked, says "Send me offers". It must be easy to ignore both and still order.
2) A screen to confirm the phone number with a 6-digit code, with "Send a new code" and an error version for a wrong code.
3) After the order: "You'll get 26 points when you collect your order."
```

### 9. Your points

```text
Using the same look, design the "Your points" page. Phone, 390 px wide.
At the top: "84 points", with progress to the next reward in words: "16 more points for £5 off".
Then a short, plain explanation: "You get 1 point for every £1 you spend, at any of our brands."
Then the history as a list with date, what happened and the points: "Order 4F7A2C, +26", "£5 reward used, −100", "Expired, −12".
Also show "40 points expire on 31 March", and the version for a new customer with no points yet.
```

### 10. Use a reward

```text
Using the same look, show the checkout for a customer with 120 points. Phone, 390 px wide.
A section says "You have a £5 reward" with the choice "Use 100 points for £5 off", which is on.
The summary then shows: Subtotal £26.50, Reward −£5.00, Total £21.50. The button says "Place order · £21.50".
Also show the version where the reward can't be used any more: "This reward has already been used. Your total is now £26.50." The customer must see the new total before ordering.
```

## Staff screens

Staff screens use the platform's own colour and stay plain. Only small marks use a brand's colour.

### 11. Kitchen board (tablet, 1280 × 800 landscape)

```text
Design the kitchen board for a landscape tablet, 1280 × 800, fixed to a kitchen wall. It must be readable from two metres and usable with wet hands. Use the plain staff look: no photos, no decoration.
Top row: the kitchen's name and a "Sound: on" button. Below it, large tabs for the stations with counts: All stations (5), Grill (3), Fryer (2).
Three columns: New (2), Cooking (2), Ready to collect (1).
Each ticket shows the code very large (4F7A2C), the collection time (18:30), then each dish: "1 × Double Stack Burger", its options "Large, Extra cheese", the brand name in small text, and its state: Waiting, Cooking or Ready. No customer names or phone numbers.
Each ticket has 48 px buttons at the bottom. New: "Accept". Cooking: "Start" and "Ready". Ready to collect: "Collected".
One ticket is late: a strong red outline and the word "Late".
A bar at the bottom says "Order 9B3E1D: ready" with a large "Undo" button. It must not move the tickets.
Also show the version with no connection: "No connection. Showing orders from 18:12. Trying again…", and the empty version: "Nothing to cook right now."
```

### 12. Orders list and one order (desktop, 1280 px wide)

```text
Using the staff look, design two desktop screens, 1280 px wide. The top menu is: Overview, Orders, Kitchen, Brands, Locations, with the person's name, their role "Admin" and "Sign out".
1) Orders: filter buttons "Open", "Collected and cancelled", "Payment not finished". A table with the columns Order, Status, Collect, Customer, Brands, Total. Show statuses New, Accepted, Preparing and Ready as badges with words. The customer is "Sam Example".
2) One order, 4F7A2C: collection time, kitchen, customer, phone 07700 900123, payment "Paid (simulated)"; the dishes with brand and station; the total; and a history of who did what and when.
Also show how the list works on a phone, 390 px wide, without scrolling sideways.
```

### 13. Overview (desktop, 1280 px wide)

```text
Using the staff look, design the first page after signing in. Desktop, 1280 px wide, same top menu.
"Hello, Sam". Two large actions: "Open kitchen display" and "See orders".
A small row of numbers for right now: Open orders 5, Late 1, Ready to collect 1.
The next five collections as a short list: time, code, status.
Links to "3 active brands" and "2 active locations".
Keep it calm. No sales charts and no invented percentages.
```

### 14. Menu editor (desktop, 1280 px wide)

```text
Using the staff look, design the menu page for one brand, Patty Parade. Desktop, 1280 px wide, same top menu.
A "New product" button. Dishes are grouped by section: Burgers, Sides, Drinks. Each row shows the name, price, VAT rate, allergens in words and a clear switch for "On sale" or "Sold out", in words as well as colour. Marking a dish sold out is the most common job here, so it must be quick.
Below: option groups such as "Choose a size (Required: pick 1)" and "Extras (Optional: up to 3)".
Also show the version for kitchen staff, who can see the menu but not change it.
```

### 15. Staff sign-in and loyalty settings (desktop, 1280 px wide)

```text
Using the staff look, design two screens.
1) Staff sign-in: a small centred card with Email, Password and "Sign in", the note "Accounts are created by an admin.", and an error version: "Email or password is incorrect."
2) Loyalty settings, for admins: a switch "Loyalty is on"; "Points for every £1 spent" (1); "Points needed for a reward" (100); "Reward value" (£5.00); "Points last for" (12 months). Beside the form, one sentence says what the settings mean for a customer: "A customer who spends £100 gets £5 off." Button "Save changes".
```

## Sign-in screens

Use the same project, so they keep Look A. Run 16 first, pick one direction, then run 17 and 18.
The side picture is drawn, not a photo, so it can be built without buying or licensing pictures.

### 16. Customer sign-in: choose the direction

```text
Using the same design system, design the customer sign-in page of our food ordering website. Show it on a desktop 1280 px wide and on a phone 390 px wide. It must feel appetising, polished and premium, not like a plain form.

Desktop: two halves. One half is a rich visual panel made of simple flat illustrated food and brand-coloured shapes (burger, fried chicken, stew bowl), drawn, not photographed. On it: the heading "One basket, every craving" and three short benefits with small icons: "Earn points on every order", "Check out faster", "See your past orders".
The other half: the heading "Welcome back", the text "Sign in to see your orders and points.", fields Email and Password with a "Show" button inside the password field, a full-width "Sign in" button, then "New here? Create an account" and "Carry on as a guest".
Phone: a short version of the visual panel on top, the form below it, with the Sign in button visible without scrolling.
Also show the wrong password version, with the message "Email or password is wrong. Please try again." above the fields.

Don't add social sign-in, "Remember me" or "Forgot password". Don't put text on a busy part of the picture.
Give me three clearly different directions for this same page.
```

### 17. Create an account

```text
Using the direction I picked, design the "Create your account" page, desktop 1280 px and phone 390 px.
Same visual panel, with the heading "Good food remembers you" and the benefits: "Earn points on every order", "A birthday treat every year", "Something extra on every fifth order".
Form: heading "Create your account", text "It takes a minute. You can also order without an account." Fields: Name, Email, Password with a "Show" button and the hint "At least 12 characters". Then an optional group "Offers and news" with two unticked checkboxes: "Email me offers" and "Text me offers". Full-width button "Create account", then "Already have an account? Sign in".
Also show one version with an error between the Password label and its field: "Use at least 12 characters."
```

### 18. Staff sign-in

```text
Design the staff sign-in page, desktop 1280 px and tablet 1280 x 800. Same family as the customer pages but calmer: white and light grey, teal, one sans-serif font, no serif.
One half is a deep teal panel with a simple line drawing of a kitchen pass with order tickets, the name "Tessma Food OS" and the text "Orders, kitchen and deliveries in one place."
The other half: heading "Staff sign-in", fields Email and Password with a "Show" button, a large full-width "Sign in" button, and the text "Accounts are created by an admin."
Don't add "Remember me", "Forgot password" or social sign-in.
```

## Menu pages with drawn food

A richer version of screens 1 to 4, in the same project and the same Look A. Run 19 first, pick one
direction, then run 20 to 23 one at a time. All the food is drawn, like the sign-in pages, so no photos
are bought or licensed. One drawing is shared by dishes of the same kind, so a new dish never needs a new picture.

### 19. Brand menu: choose the direction

```text
Using the same design system and the same flat illustrated food style as our sign-in page, redesign the menu page of our food ordering website. Show it on a phone 390 px wide and on a desktop 1280 px wide. It must feel appetising, polished and premium, not like a plain list.

From top to bottom:
- A link back to "Sample Street Kitchen"
- Links for the three brands at this kitchen, each in its own colour: Patty Parade (red), Cluck Harbour (yellow, with dark text) and Slow Pot Club (blue). Patty Parade is the current one, marked with a tick as well as a ring.
- A wide banner in Patty Parade's red: the name, "Smashed, stacked and served hot", and a drawn burger and fries on one side. Text never sits on top of the drawing.
- Buttons that jump to the sections: Burgers, Sides, Drinks. They stay at the top while scrolling.
- Dish cards under a heading for each section. Every card has a drawn picture of that kind of food on a soft tint, the name, a one-line description, allergens in words, the price and an "Add" button:
  Burgers: Double Stack Burger £8.50, contains gluten, milk, mustard. Mushroom Melt £7.50, contains gluten, milk.
  Sides: Sea Salt Fries £3.50, no allergens declared. Onion Rings £4.00, contains gluten, sold out: a quieter card with the words "Sold out" and no Add button.
  Drinks: Cloudy Lemonade £2.50, no allergens declared.
- A bar fixed to the bottom: "View basket · 4 items" and "£26.50".

Phone: one card per row, with the drawing small and to the side, so at least three dishes fit on the screen. Desktop: two or three cards per row.
Drawings only, no photographs. Don't add ratings, reviews, calories, "popular" labels, search, favourites, offers or delivery times.
Give me three clearly different directions for this same page. Keep the content, readable text and 44 px touch targets in all three.
```

### 20. Choose a kitchen

```text
Using the direction I picked, design the first page: choose a kitchen. Phone 390 px and desktop 1280 px.
At the top, a welcoming teal banner with drawn food from all the brands on one side, the heading "Tessma Demo Foods" and the text "Choose a kitchen to see what it's cooking."
Then two kitchen cards, each one large link with a simple drawing of a kitchen shopfront, the name, the address, and its brands as small coloured labels with their names:
"Sample Street Kitchen, 1 Sample Street, Testford": Patty Parade, Cluck Harbour, Slow Pot Club
"Mill Lane Kitchen, 2 Mill Lane, Testford": Patty Parade, Slow Pot Club
Below them, a quieter card: "Catering for an event", "Weddings, office lunches and parties. Tell us what you're planning."
Also show the empty version: "No kitchens are open for orders right now. Please check back later."
Don't add a map, distances, ratings, opening times or a search box.
```

### 21. Choose a brand

```text
Using the same direction, design the page for one kitchen. Phone 390 px and desktop 1280 px.
A link back to "All kitchens", the heading "Sample Street Kitchen" and "1 Sample Street, Testford". One line: "Dishes from every brand can go in one basket."
Three large brand cards, the stars of the page. Same layout, each in its own colour with its own drawn food:
Patty Parade, red, a burger: "Smashed, stacked and served hot"
Cluck Harbour, yellow with dark text, fried chicken: "Crispy chicken, big flavour"
Slow Pot Club, blue, a steaming stew bowl: "Slow-cooked stews and rice"
Then a smaller card, "Do we deliver to you?", with the field "Your postcode" and the button "Check postcode". Also show it after an answer: "Yes, we deliver to you", "Delivery is £2.49, for orders of £12.00 or more."
A bar fixed to the bottom: "View basket · 4 items" and "£26.50".
Also show how the page looks with four brands, so the cards never leave an awkward gap.
```

### 22. Choose options for a dish

```text
Using the same direction, design the window that opens after pressing "Add" on Double Stack Burger. Phone 390 px: a sheet from the bottom, over the dimmed menu. Desktop 1280 px: a centred window.
At the top: the drawn burger on a soft red tint, a close button, the brand name Patty Parade, the dish name, "Two smashed patties, cheese and pickles", and the allergens in words: gluten, milk, mustard. Keep the drawing short, so the first choices show without scrolling.
"Choose a size (Required: pick 1)": Regular, selected, and Large +£2.00.
"Extras (Optional: up to 3)": Extra cheese +£1.00, Pickles, Crispy onions +£0.50.
A field "Note for the kitchen (optional)" with the hint "For example: no onions, less spicy. Tell us about allergies at the checkout."
Fixed at the bottom: a quantity control with minus and plus, and a button in the brand's colour, "Add 1 · £8.50".
Also show the version where the size is missing, with "Choose a size" in words under that group.
```

### 23. The set of food drawings

```text
Using exactly the same illustration style as the pages above, draw a set of 12 food pictures on one sheet, in a grid of 4 by 3. Each is one item, centred, the same size and seen from the same angle, on a plain background, with no text, logos, faces or hands:
burger, fries, onion rings, fried chicken pieces, chicken wrap, stew bowl, rice bowl, pizza, noodles, dumplings, waffle dessert, cold drink.
Flat shapes, few colours, no gradients and no fine detail, so each one is still clear at 72 px and can be redrawn as a simple SVG.
```

## Checklist for every screen

- [ ] Text is easy to read on its background, and also on the yellow brand
- [ ] Buttons and choices are at least 44 px tall (48 px in the kitchen)
- [ ] Every status has a word, not just a colour
- [ ] Allergens are visible without a tap
- [ ] No real names, brands or prices, and no features that weren't asked for
- [ ] The empty and error versions exist, where the prompt asks for them

## What these designs need that the app doesn't have yet

Approving these screens also approves this extra work.

| In the design | What is missing today |
|---|---|
| Food photos (1) | Dishes have no photo field, and there's nowhere to store pictures. The version without a photo works today |
| Food drawings (19 to 23) | The app has no way to say which drawing a dish or brand uses. It needs a small setting for that, but no photo storage |
| Numbers and next collections (13) | The overview only counts active brands and locations |
| All loyalty screens (8, 9, 10, 15) | Nothing exists yet: no customer accounts, consent, points or discounts at checkout |
| Codes by text message (8) | Needs a paid SMS service, so needs approval. Until then the code would be simulated |
