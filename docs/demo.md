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

## Sharing a temporary link
For a demo your manager watches from their own computer. The link works only while your computer is on
and everything below is running. Only the web app is shared: the API and the database stay private.

1. In `.env`, set `PREVIEW_PASSWORD` to a new random value (at least 16 characters). This command makes one:
   `node -e "console.log(require('crypto').randomBytes(18).toString('base64url'))"`. Also make sure
   `SEED_ADMIN_PASSWORD` is long and random; after changing it, run `npm run db:seed`.
2. Run `npm run build`, then in two terminals `npm run start:api` and `npm run start:web`. These are the
   fast production versions, and they don't restart when a file changes.
3. Check http://localhost:3000: the browser asks for a password (any user name, then `PREVIEW_PASSWORD`).
4. Run `cloudflared tunnel --url http://localhost:3000`. It prints an `https://….trycloudflare.com` address.
5. Send your manager the address, and the password **in a different message or app**.
6. Afterwards: press Ctrl+C in the tunnel's terminal (the link stops working), stop both servers, and
   empty `PREVIEW_PASSWORD` in `.env` again.

Know the limits: the address changes every time, Cloudflare's quick tunnels are meant for testing, and
anyone with the link and the password can place (simulated) orders. Never share real data this way.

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
- Payments are simulated, or in Stripe's test mode when its test keys are in `.env` ([ADR 0040](decisions/0040-stripe-test-payments.md)). No real money moves.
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
