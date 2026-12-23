# 0021: Notes from the customer, and allergies

Date: 23 Dec 2026. Status: accepted for the demo; the allergy rule and its wording are for the manager to confirm.

## Context
Customers want to write "no onions" to the kitchen and "ring the bell" to the driver. Some will write an allergy, which is not a
wish: missing it can hurt someone.

## Decision
- **Three separate texts**, each going only to who needs it: a note per dish (140 characters) for the kitchen, a note for the driver
  (200, deliveries only), and allergies for the whole order (200).
- **Allergies have to be read.** An order with one can't be accepted until someone in the kitchen confirms that they read it. The
  API insists (409 `allergies_unread`), not only the screen, also after an undo. The audit log says that it was read, not what it was.
- **The allergy stays on every station's ticket** until the order is handed over, in words and not only in colour.
- **Ticking the allergy box without writing one is an error**, never silently "no allergy". If a dish's note mentions an allergy, the
  box is already ticked at the checkout.
- **A note never changes the price.** Paid extras are options on the menu, and the form says so.
- **The same dish with another note is another line.** Dish notes are kept in the browser with the basket; allergies and the
  driver's note are not.
- **Not on the customer's order page**, because anyone with that link can open it. The driver sees only the driver's note.

## Known limits
- An allergy is health data. How long to keep it, and the customer's consent, need a decision before real customers.
- The app doesn't compare the allergy with a dish's allergens: free text can't be matched safely. A person decides.
- An allergy written only in a dish's note is shown as a note, if the customer unticks the box.
- "Contact the kitchen" needs a phone number on the kitchen's page, which doesn't exist yet.
- The kitchen can't answer a note, except by calling. A note it can't follow is no reason to refuse the order.
