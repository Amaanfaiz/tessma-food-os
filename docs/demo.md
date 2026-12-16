# Phase 1 demo (about 8 minutes)

**The story**: one customer orders from two brands in one basket, and the kitchen cooks it station by
station. All data is made up and no money moves.

## Before you start
1. Start Docker Desktop, then run `npm run db:up`, `npm run db:migrate` and `npm run db:seed`.
2. In two terminals: `npm run dev:api` and `npm run dev:web`.
3. Open window A, the customer: http://localhost:3000/order.
4. Open window B, the staff: http://localhost:3000/staff. Sign in as `admin@tessma.example.test` (the
   password is `SEED_ADMIN_PASSWORD` in your `.env`; don't show that file on screen).
5. **Place one practice order and take it to "Collected".** Each page is slow the first time it opens in
   development, and this also proves that everything works.
6. Close other heavy programs: they slow the demo down a lot.

Put the two windows side by side. In the kitchen, press **Sound: off** once to turn the chime on, and
check that your computer's volume is up.

## The demo
| # | Window | Do | Say |
|---|---|---|---|
| 1 | B | Open **Kitchen** | "This hangs on the kitchen wall. There are no customer names on it." |
| 2 | A | Choose Altrincham, then BUNMOB. Add a Classic Smash Burger with bacon | "Allergens are shown before buying. A missing declaration can't be saved by accident." |
| 3 | A | Choose BIRYANISM, add a Chicken Dum Biryani, open the basket | "Two brands, one basket. The server works out every price and the VAT." |
| 4 | A | Checkout: name `Demo Customer`, phone `07700 900123` (reserved for fiction), pick a time | "Times follow the kitchen's opening hours." |
| 5 | A | Choose **Decline the payment**, place the order | "Nothing was ordered, and the basket is still there. The kitchen saw nothing." |
| 6 | A | Choose **Approve the payment**, place the order | "Watch the kitchen, and listen." The order appears within about two seconds, with a chime |
| 7 | B | **Accept**. Open **Grill**: only the burger. **Start**, **Ready** | "Each station sees only its own dishes." |
| 8 | B | Open **Rice**: **Ready**. Then **Undo**, and **Ready** again. Open **All**: the order is under "Ready to collect" | "A wrong tap can be taken back. The order is ready when its last dish is." |
| 9 | A | Wait about five seconds: the page changes to "Ready to collect" by itself | "The customer says this code at the counter." |
| 10 | B | **Collected**. Open **Orders → Collected and cancelled** → the order | "Who did what, and when." |
| 11 | B | Brands → BUNMOB → Menu: mark Skin-on Fries sold out. A: open BUNMOB | "It's off sale straight away." Then make it available again |

## If something goes wrong
- **"No connection" in the kitchen**: the API stopped. Start `npm run dev:api` again; the screen recovers by
  itself. It's a good thing to show.
- **A button does nothing on a page you just opened**: wait a second and press again (development mode).
- **After 22:00**, the first collection times are tomorrow's. The demo still works.

## Say this honestly
- The payment is simulated. Stripe needs an account and approval.
- It runs on this computer only; it isn't hosted.
- Stations, opening hours and menus are examples.

## Questions for the manager
1. May we open a Stripe **test** account?
2. What are the real stations, and which dishes does each one cook?
3. Are the steps right: accepted → preparing → ready → collected? Who may refuse an order, and when?
4. Where should the preview be hosted?
5. Are the four brand names real? The repository is public.
6. Which sign-in provider should staff use?
7. Which Phase 2 item comes first?
