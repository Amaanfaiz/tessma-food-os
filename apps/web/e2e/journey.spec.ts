import { randomBytes } from "node:crypto";
import { expect, test, type Browser, type Page } from "@playwright/test";

/**
 * The demo (docs/demo.md) in a real browser: a customer and the kitchen, each in their own window.
 * Prices and dishes are the synthetic seed data. Rules and edge cases are tested in the API and
 * component tests; this one proves that the screens and the API work together.
 */
const password = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is set by playwright.config.ts.`);
  return value;
};

/** Visible text only: Next.js keeps the pages before this one in the document, hidden. */
const text = (page: Page, value: string | RegExp) => page.getByText(value).filter({ visible: true });

/** A form field by its exact label, on the visible page only. */
const field = (page: Page, label: string) => page.getByLabel(label, { exact: true }).filter({ visible: true });

/** A separate window with its own cookies and basket. */
async function openWindow(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  return { page, problems };
}

/** The three dots of an order on the kitchen's screen. */
const more = (page: Page, reference: string) => page.getByRole("button", { name: `More for order ${reference}` }).click();

async function signIn(page: Page, email: string, secret: string) {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(secret);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test("a customer orders from two brands and the kitchen cooks it", async ({ browser }) => {
  const { page: staff, problems: staffProblems } = await openWindow(browser);
  const { page: customer, problems: customerProblems } = await openWindow(browser);
  const stations = staff.getByRole("navigation", { name: "Stations" });
  const basket = customer.getByRole("link", { name: /View basket/ });
  let reference = "";
  let collectionTime = "";
  const ticket = () => staff.getByRole("article", { name: `Order ${reference}` });

  await test.step("staff sign in and open the kitchen", async () => {
    await staff.goto("/staff/kitchen"); // signed out: sent to the sign-in page
    await expect(staff.getByRole("heading", { name: "Staff sign-in" })).toBeVisible();
    await signIn(staff, "admin@tessma.example.test", "not-the-right-password");
    await expect(text(staff, "Email or password is incorrect.")).toBeVisible();
    await signIn(staff, "admin@tessma.example.test", password("BROWSER_TEST_ADMIN_PASSWORD"));
    await expect(staff.getByRole("heading", { name: /^Hello/ })).toBeVisible();
    await staff.getByRole("link", { name: "Kitchen", exact: true }).click();
    await expect(text(staff, "Nothing to cook right now")).toBeVisible();
  });

  await test.step("the customer fills one basket from two brands", async () => {
    await customer.goto("/order");
    await customer.getByRole("link", { name: /Altrincham/ }).click();
    await customer.getByRole("link", { name: /BUNMOB/ }).click();
    await customer.getByRole("button", { name: "Add Classic Smash Burger" }).click();
    const options = customer.getByRole("dialog");
    await expect(options.getByText(/Contains:.*Milk/)).toBeVisible();
    await options.getByLabel(/Bacon/).check();
    await options.getByRole("button", { name: /^Add 1/ }).click();
    await expect(basket).toContainText("1 item");
    await customer.getByRole("link", { name: "BIRYANISM" }).click();
    await customer.getByRole("button", { name: "Add Chicken Dum Biryani" }).click();
    await expect(options).toBeVisible();
    await customer.goBack(); // with the dish still open: the page before must work, not be blocked
    await customer.getByRole("link", { name: "BIRYANISM" }).click();
    await customer.getByRole("button", { name: "Add Chicken Dum Biryani" }).click();
    await options.getByRole("button", { name: /^Add 1/ }).click();
    await expect(basket).toContainText("2 items");
    await basket.click();
    await expect(text(customer, "£19.40")).toBeVisible();
    await customer.getByRole("link", { name: "Go to checkout" }).click();
  });

  const placeOrder = customer.getByRole("button", { name: /^Place order/ });
  await test.step("a declined payment orders nothing and keeps the basket", async () => {
    await customer.getByLabel("Name").fill("Demo Customer");
    await customer.getByLabel("Phone number").fill("07700 900123");
    await customer.getByLabel("Decline the payment").check();
    await placeOrder.click();
    await expect(text(customer, /The payment didn’t go through/)).toBeVisible();
    await expect(text(customer, "1 × Chicken Dum Biryani")).toBeVisible();
    await expect(text(staff, "Nothing to cook right now")).toBeVisible();
  });

  await test.step("an approved payment reaches the kitchen by itself", async () => {
    await customer.getByLabel("Approve the payment").check();
    // The last time on offer, so it can't pass while this test runs.
    const times = customer.getByLabel(/^Collect from/);
    collectionTime = (await times.locator("option").last().getAttribute("value")) ?? "";
    await times.selectOption(collectionTime);
    await placeOrder.click();
    await expect(customer.getByRole("heading", { name: "Order placed" })).toBeVisible();
    reference = (await text(customer, /^[0-9A-F]{6}$/).textContent()) ?? "";
    await expect(ticket()).toContainText("Classic Smash Burger");
    await expect(ticket()).toContainText("Bacon");
    await expect(ticket()).toContainText("Chicken Dum Biryani");
    await expect(text(staff, "Demo Customer")).toHaveCount(0); // no names on the wall
  });

  await test.step("each station cooks its own dish, and a wrong tap is undone", async () => {
    await ticket().getByRole("button", { name: /^Accept/ }).click();
    await expect(customer.getByRole("heading", { name: "Order accepted" })).toBeVisible();

    await stations.getByRole("link", { name: /^Grill/ }).click();
    await expect(ticket()).not.toContainText("Chicken Dum Biryani");
    await ticket().getByRole("button", { name: /^Start/ }).click();
    await ticket().getByRole("button", { name: /^Ready/ }).click();
    await expect(ticket()).toHaveCount(0); // nothing left for the grill
    await expect(customer.getByRole("heading", { name: "Being prepared" })).toBeVisible();

    await stations.getByRole("link", { name: /^Rice/ }).click();
    await expect(ticket()).not.toContainText("Classic Smash Burger");
    await ticket().getByRole("button", { name: /^Ready/ }).click();
    await expect(ticket()).toHaveCount(0);
    await stations.getByRole("link", { name: /^All/ }).click();
    await ticket().getByRole("button", { name: /^Collected/ }).click();
    await staff.getByRole("button", { name: /^Handed over/ }).click();
    await staff.getByRole("button", { name: `Bring back order ${reference}` }).click();
    await more(staff, reference);
    await staff.getByRole("button", { name: "Message the customer" }).click();
    await staff.getByLabel("Your message").fill("Please bring a bag.");
    await staff.getByRole("button", { name: "Send", exact: true }).click();
    await expect(staff.getByRole("log")).toContainText("Please bring a bag.");
    await staff.getByRole("button", { name: "Close" }).click();
    await expect(text(customer, "Please bring a bag.")).toBeVisible();
    await stations.getByRole("link", { name: /^Rice/ }).click();
    await expect(ticket()).toHaveCount(0);
  });

  await test.step("the customer sees it is ready without reloading, and collects it", async () => {
    await expect(customer.getByRole("heading", { name: "Ready to collect" })).toBeVisible();
    await stations.getByRole("link", { name: /^All/ }).click();
    await ticket().getByRole("button", { name: /^Collected/ }).click();
    await expect(ticket()).toHaveCount(0);
    await expect(customer.getByRole("heading", { name: "Collected" })).toBeVisible();
    // Every step has its time, on the kitchen's clock.
    for (const step of ["Order placed", "Order accepted", "Being prepared", "Ready to collect", "Collected"])
      await expect(customer.getByRole("list", { name: "Order progress" }).getByRole("listitem").filter({ hasText: step })).toContainText(/\d\d:\d\d$/);

    await staff.getByRole("link", { name: "Orders", exact: true }).click();
    await staff.getByRole("link", { name: "Finished and cancelled" }).click();
    await staff.getByRole("link", { name: reference }).click();
    await expect(text(staff, "Undone: back to Ready")).toBeVisible();
    await expect(text(staff, "Demo Customer")).toBeVisible();
  });

  await test.step("the customer rates it, and an admin follows a low rating up", async () => {
    await customer.getByRole("button", { name: "Send feedback" }).click();
    await expect(text(customer, "Choose a rating.")).toBeVisible();
    await customer.getByLabel(/^Bad/).check();
    await field(customer, "What should we know? (optional)").fill("The rice was cold.");
    await customer.getByRole("button", { name: "Send feedback" }).click();
    await expect(customer.getByRole("heading", { name: "Thank you for your feedback" })).toBeVisible();
    await customer.reload();
    await expect(customer.getByRole("heading", { name: "Thank you for your feedback" })).toBeVisible();

    await staff.getByRole("link", { name: "Feedback", exact: true }).click();
    await expect(text(staff, "The rice was cold.")).toBeVisible();
    await expect(text(staff, "2 of 5 · Bad")).toBeVisible();
    await field(staff, "What did you do about it? (optional)").fill("Checked the hot shelf.");
    await staff.getByRole("button", { name: /^Mark as dealt with/ }).click();
    await expect(text(staff, `Order ${reference} is marked as dealt with.`)).toBeVisible();
    await expect(text(staff, "Nothing to follow up")).toBeVisible();
    await staff.getByRole("link", { name: /^All/ }).click();
    await expect(text(staff, "Checked the hot shelf.")).toBeVisible();
  });

  await test.step("the order counts in the sales figures, for each of its brands", async () => {
    await staff.getByRole("link", { name: "Sales", exact: true }).click();
    const totals = staff.getByRole("region", { name: "Totals" });
    await expect(totals).toContainText("£19.40");
    const brand = (name: string) => staff.getByRole("listitem").filter({ hasText: name, visible: true });
    await expect(brand("BUNMOB")).toContainText("1 order");
    await expect(brand("BIRYANISM")).toContainText("1 order");
    await staff.getByRole("link", { name: "Today", exact: true }).click();
    await expect(staff.getByRole("link", { name: "Today", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(totals).toContainText("£19.40");
  });

  await test.step("a dish marked sold out can't be ordered", async () => {
    await staff.getByRole("link", { name: "Brands", exact: true }).click();
    await staff.getByRole("link", { name: /BUNMOB/ }).first().click();
    await staff.getByRole("link", { name: /menu/i }).first().click();
    await staff.getByRole("button", { name: "Mark Skin-on Fries sold out" }).click();
    await expect(staff.getByRole("button", { name: "Make Skin-on Fries available" })).toBeVisible();
    await customer.goto("/order/altrincham/bunmob");
    await expect(customer.getByRole("button", { name: "Add Loaded Fries" })).toBeVisible();
    await expect(customer.getByRole("button", { name: "Add Skin-on Fries" })).toHaveCount(0);
  });

  await test.step("an admin gives a dish another photo", async () => {
    const photo = customer.getByRole("listitem").filter({ hasText: "Loaded Fries", visible: true }).locator("img");
    await expect(photo).toHaveAttribute("src", /^\/photos\/loaded_fries-/);
    await staff.getByRole("link", { name: "Loaded Fries" }).click();
    await expect(staff.getByRole("radio", { name: "Loaded fries" })).toBeChecked();
    await staff.getByRole("radio", { name: "Tortilla chips and guacamole" }).check();
    await staff.getByRole("button", { name: "Save changes" }).click();
    await expect(staff.getByRole("button", { name: "Mark Loaded Fries sold out" })).toBeVisible();
    await customer.reload();
    await expect(photo).toHaveAttribute("src", /^\/photos\/guacamole-/);
  });

  await test.step("a full collection time can't be chosen any more", async () => {
    await customer.getByRole("button", { name: "Add Loaded Fries" }).click();
    // The button becomes − 1 +, and the last one is never taken out without asking.
    await customer.getByRole("button", { name: "Decrease quantity of Loaded Fries" }).click();
    await customer.getByRole("dialog").getByRole("button", { name: "Yes, remove" }).click();
    await expect(basket).toHaveCount(0);
    await customer.getByRole("button", { name: "Add Loaded Fries" }).click();
    await basket.click();
    await customer.getByRole("link", { name: "Go to checkout" }).click();
    const time = customer.getByLabel(/^Collect from/).locator(`option[value="${collectionTime}"]`);
    await expect(time).toHaveCount(1);

    await staff.getByRole("link", { name: "Locations", exact: true }).click();
    await staff.getByRole("link", { name: /Altrincham/ }).first().click();
    const limit = staff.getByLabel("Most orders per collection time");
    await limit.fill("lots");
    await staff.getByRole("button", { name: "Save opening hours" }).click();
    await expect(text(staff, "Enter 1 to 500.")).toBeVisible();
    await limit.fill("1");
    await staff.getByRole("button", { name: "Save opening hours" }).click();
    await expect(text(staff, "Opening hours saved.")).toBeVisible();
    await expect(limit).toHaveValue("1");

    await customer.reload();
    await expect(placeOrder).toBeVisible();
    await expect(time).toHaveCount(0);
  });

  await test.step("a holiday closes the kitchen for that date, and removing it opens it again", async () => {
    const date = collectionTime.slice(0, 10); // opening hours are far from midnight, so this is also the local date
    const times = customer.locator(`option[value^="${date}"]`);
    await expect(times).not.toHaveCount(0);

    await staff.getByLabel("Date", { exact: true }).fill(date);
    await staff.getByLabel("Closed all day").uncheck();
    await staff.getByLabel("Opens", { exact: true }).fill("15:00");
    await staff.getByLabel("Closes", { exact: true }).fill("14:00");
    await staff.getByRole("button", { name: "Save date" }).click();
    await expect(text(staff, "Closing must be after opening.")).toBeVisible();
    await staff.getByLabel("Closed all day").check();
    await staff.getByRole("button", { name: "Save date" }).click();
    await expect(text(staff, "Closed all day").first()).toBeVisible();
    await expect(staff.getByRole("region", { name: "Holidays and special hours" }).getByRole("button", { name: /^Remove / })).toHaveCount(1);
    await customer.reload();
    await expect(customer.getByRole("main")).toBeVisible();
    await expect(times).toHaveCount(0);

    await staff.getByRole("region", { name: "Holidays and special hours" }).getByRole("button", { name: /^Remove / }).click();
    await expect(text(staff, /is back to normal hours/)).toBeVisible();
    await customer.reload();
    await expect(times).not.toHaveCount(0);
  });

  expect([...staffProblems, ...customerProblems]).toEqual([]);
});

test("a customer searches every brand, filters by diet, and an admin confirms another dish", async ({ page, browser }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/order/altrincham");
  const search = page.getByRole("searchbox");
  const found = page.getByRole("status").filter({ hasText: /dish/ });
  await search.fill("chicken");
  await expect(page.getByRole("link", { name: /Chicken Dum Biryani/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /CHICKWAVE.*Grilled Thigh Box|Crispy Wings/ }).first()).toBeVisible();
  await page.getByRole("button", { name: "Vegan", exact: true }).click();
  await expect(found).toHaveText("No dishes found");
  await search.fill("chips");
  await expect(found).toHaveText("1 dish");
  await expect(page).toHaveURL(/q=chips&diet=vegan/);

  // To the dish and back: the search is still there.
  await page.getByRole("link", { name: /Skin-on Fries/ }).click();
  await expect(page.getByRole("heading", { name: "BUNMOB", level: 1 })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Skin-on Fries" })).toBeInViewport();
  await page.goBack();
  await expect(page.getByRole("searchbox", { name: /Altrincham/ })).toHaveValue("chips");
  await expect(found).toHaveText("1 dish");

  // An admin confirms a dish as halal; a diet that can't be right is refused.
  const staff = await (await browser.newContext()).newPage();
  await staff.goto("/staff/sign-in");
  await signIn(staff, "admin@tessma.example.test", password("BROWSER_TEST_ADMIN_PASSWORD"));
  await expect(staff.getByRole("heading", { name: "Today" })).toBeVisible();
  await staff.goto("/staff/brands/00000000-0000-7000-8000-000000000301/menu");
  await staff.getByRole("link", { name: "Loaded Fries", exact: true }).click();
  await staff.getByRole("checkbox", { name: "Vegan" }).check();
  await staff.getByRole("button", { name: "Save changes" }).click();
  await expect(text(staff, "A dish with milk can’t be vegan. Check the diets and the allergens.")).toBeVisible();
  await staff.getByRole("checkbox", { name: "Vegan" }).uncheck();
  await staff.getByRole("checkbox", { name: "Halal" }).check();
  await staff.getByRole("button", { name: "Save changes" }).click();
  await expect(staff.getByRole("heading", { name: /BUNMOB/ })).toBeVisible();

  // On the brand's own page: with the filters, and straight into the basket.
  await page.goto("/order/altrincham/bunmob");
  await page.getByRole("button", { name: "Halal", exact: true }).click();
  await expect(found).toHaveText("1 dish");
  await page.getByRole("button", { name: "Add Loaded Fries" }).click();
  await expect(page.getByRole("link", { name: /View basket/ })).toBeVisible();
});

test("kitchen staff can run the kitchen but not change the menu", async ({ page }) => {
  await page.goto("/staff/sign-in");
  await signIn(page, "kitchen@tessma.example.test", password("BROWSER_TEST_KITCHEN_PASSWORD"));
  await expect(page.getByRole("heading", { name: /^Hello/ })).toBeVisible();
  await page.getByRole("link", { name: "Kitchen", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Altrincham Kitchen" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sales", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Catering", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Discounts", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Feedback", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Activity", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Loyalty", exact: true })).toHaveCount(0);
  await page.goto("/staff/sales");
  await expect(text(page, "Only admins and managers can see sales.")).toBeVisible();
  await page.goto("/staff/brands/00000000-0000-7000-8000-000000000301/menu");
  await expect(page.getByRole("heading", { name: /BUNMOB/ })).toBeVisible();
  await expect(text(page, "Classic Smash Burger")).toBeVisible();
  await expect(page.getByRole("button", { name: /sold out/ })).toHaveCount(0);
});

test("an admin finds every page behind the menu button on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/staff/sign-in");
  await signIn(page, "admin@tessma.example.test", password("BROWSER_TEST_ADMIN_PASSWORD"));
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  const links = page.getByRole("navigation", { name: "Staff" }).getByRole("link");
  await expect(links).toHaveCount(0);
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await expect(links).toHaveCount(17);
  await links.getByText("Sales", { exact: true }).click();
  await expect(page.getByRole("heading", { name: "Sales", exact: true })).toBeVisible();
  await expect(links).toHaveCount(0);
});

test("an admin adds someone, who chooses their own password and only then gets in", async ({ browser }) => {
  const { page: admin, problems: adminProblems } = await openWindow(browser);
  const { page: cook, problems: cookProblems } = await openWindow(browser);
  const email = "sam@tessma.example.test";

  await admin.goto("/staff/sign-in");
  await signIn(admin, "admin@tessma.example.test", password("BROWSER_TEST_ADMIN_PASSWORD"));
  await admin.getByRole("link", { name: "Team", exact: true }).click();
  await admin.getByRole("link", { name: "Add someone" }).click();
  await field(admin, "Name").fill("Sam Example");
  await field(admin, "Email").fill(email);
  await field(admin, "Altrincham Kitchen").uncheck();
  await admin.getByRole("button", { name: "Create account" }).click();
  await expect(text(admin, "Choose at least one kitchen.")).toBeVisible();
  await expect(field(admin, "Email")).toHaveValue(email);
  await field(admin, "Altrincham Kitchen").check();
  await admin.getByRole("button", { name: "Create account" }).click();
  const shown = text(admin, /^([a-z2-9]{4}-){3}[a-z2-9]{4}$/);
  const temporary = (await shown.textContent()) ?? "";

  await cook.goto("/staff/sign-in");
  await signIn(cook, email, temporary);
  await expect(cook.getByRole("heading", { name: "Choose your own password" })).toBeVisible();
  await cook.goto("/staff/orders"); // no way round it
  await expect(cook.getByRole("heading", { name: "Choose your own password" })).toBeVisible();
  const own = `own-${temporary}`;
  await field(cook, "Current password").fill(temporary);
  await field(cook, "New password").fill(own);
  await field(cook, "New password again").fill("something else");
  await cook.getByRole("button", { name: "Save password" }).click();
  await expect(text(cook, "The two new passwords are different.")).toBeVisible();
  await field(cook, "Current password").fill(temporary);
  await field(cook, "New password").fill(own);
  await field(cook, "New password again").fill(own);
  await cook.getByRole("button", { name: "Save password" }).click();
  await expect(cook.getByRole("heading", { name: "Hello, Sam Example" })).toBeVisible();
  await expect(cook.getByRole("link", { name: "Team", exact: true })).toHaveCount(0);

  await admin.getByRole("link", { name: "Back to the team" }).click();
  // The temporary password is gone, also from the hidden page that Next.js keeps.
  await expect(admin.getByText(temporary)).toHaveCount(0);
  await admin.getByRole("link", { name: "Add someone" }).click();
  await expect(field(admin, "Name")).toHaveValue("");
  await admin.getByRole("link", { name: "Team", exact: true }).click();
  await admin.getByRole("link", { name: "Sam Example" }).click();
  await expect(admin.getByRole("heading", { name: "Sam Example" })).toBeVisible();
  await field(admin, "Active").uncheck();
  await admin.getByRole("button", { name: "Save changes" }).click();
  await expect(admin.getByRole("heading", { name: "Team" })).toBeVisible();
  await expect(admin.getByText("Switched off", { exact: true }).filter({ visible: true })).toBeVisible();
  await cook.goto("/staff/orders");
  await expect(cook.getByRole("heading", { name: "Staff sign-in" })).toBeVisible();

  expect([...adminProblems, ...cookProblems]).toEqual([]);
});

test("a manager runs their own kitchen and hires for it, but sees nothing of the rest", async ({ browser }) => {
  const { page: admin, problems: adminProblems } = await openWindow(browser);
  const { page: manager, problems: managerProblems } = await openWindow(browser);

  await admin.goto("/staff/sign-in");
  await signIn(admin, "admin@tessma.example.test", password("BROWSER_TEST_ADMIN_PASSWORD"));
  await admin.getByRole("link", { name: "Team", exact: true }).click();
  await admin.getByRole("link", { name: "Add someone" }).click();
  await field(admin, "Name").fill("Mo Example");
  await field(admin, "Email").fill("mo@tessma.example.test");
  await admin.getByRole("radio", { name: /^Manager/ }).check();
  await expect(admin.getByRole("group", { name: "Kitchens they run" })).toBeVisible();
  await field(admin, "Altrincham Kitchen").check();
  await admin.getByRole("button", { name: "Create account" }).click();
  const temporary = (await text(admin, /^([a-z2-9]{4}-){3}[a-z2-9]{4}$/).textContent()) ?? "";

  await manager.goto("/staff/sign-in");
  await signIn(manager, "mo@tessma.example.test", temporary);
  const own = `own-${temporary}`;
  await field(manager, "Current password").fill(temporary);
  await field(manager, "New password").fill(own);
  await field(manager, "New password again").fill(own);
  await manager.getByRole("button", { name: "Save password" }).click();
  await expect(manager.getByRole("heading", { name: "Hello, Mo Example" })).toBeVisible();
  await expect(text(manager, "Sales so far")).toBeVisible();
  const links = manager.getByRole("navigation", { name: "Staff" }).getByRole("link");
  await expect(links).toHaveText(["Overview", "Orders", "Kitchen", "Till", "Tables", "Sold out and prices", "Hours and settings", "Menus", "Team", "Sales", "Feedback"]);

  // Their kitchen: hours and tables, but not the address, the brands or the delivery fees.
  await links.getByText("Hours and settings").click();
  await manager.getByRole("link", { name: "Altrincham Kitchen" }).click();
  await expect(manager.getByRole("heading", { name: "Opening hours and collection" })).toBeVisible();
  await expect(text(manager, "An admin changes the address and the brands.")).toBeVisible();
  await expect(text(manager, "Areas, fees and minimum orders are set by an admin.")).toBeVisible();
  await expect(manager.getByRole("button", { name: "Add area" })).toHaveCount(0);

  // Sold out in their kitchen: customers see it at once.
  const { page: customer, problems: customerProblems } = await openWindow(browser);
  await links.getByText("Sold out and prices").click();
  await expect(manager.getByRole("heading", { name: "Dishes · Altrincham Kitchen" })).toBeVisible();
  await manager.getByRole("link", { name: "BUNMOB", exact: true }).click();
  await manager.getByRole("button", { name: "Mark sold out: Double Smash Burger" }).click();
  await expect(text(manager, "Sold out here")).toBeVisible();
  await customer.goto("/order/altrincham/bunmob");
  await expect(customer.getByRole("button", { name: "Add Double Smash Burger" })).toHaveCount(0);
  await manager.getByRole("button", { name: "Back on the menu: Double Smash Burger" }).click();
  await expect(text(manager, "Sold out here")).toHaveCount(0);
  await customer.reload();
  await expect(customer.getByRole("button", { name: "Add Double Smash Burger" })).toBeVisible();

  // A new price waits for the admin, and then for the next morning.
  await manager.getByRole("button", { name: "Change price: Double Smash Burger" }).click();
  await field(manager, "New price in this kitchen (£)").fill("cheap");
  await manager.getByRole("button", { name: "Ask an admin" }).click();
  await expect(text(manager, "Enter the price in pounds and pence, like 8.95.")).toBeVisible();
  await field(manager, "New price in this kitchen (£)").fill("77.70");
  await manager.getByRole("button", { name: "Ask an admin" }).click();
  await expect(text(manager, "Mo Example asked for £77.70.")).toBeVisible();
  const { page: approver, problems: approverProblems } = await openWindow(browser);
  await approver.goto("/staff/sign-in");
  await signIn(approver, "admin@tessma.example.test", password("BROWSER_TEST_ADMIN_PASSWORD"));
  await approver.getByRole("link", { name: "Double Smash Burger" }).click();
  await approver.getByRole("button", { name: "Yes, change the price of Double Smash Burger" }).click();
  await expect(text(approver, /^Approved. Double Smash Burger at Altrincham Kitchen costs £77.70 from /)).toBeVisible();
  await manager.reload();
  await expect(text(manager, /^£77.70 from /)).toBeVisible();
  await customer.reload();
  await expect(customer.getByRole("button", { name: "Add Double Smash Burger" })).toBeVisible();
  await expect(text(customer, "£77.70")).toHaveCount(0);

  // Their team: no managers or admins to see or to make.
  await links.getByText("Team", { exact: true }).click();
  await expect(manager.getByRole("link", { name: "Demo Kitchen" })).toBeVisible();
  await expect(manager.getByRole("link", { name: /Demo Admin|Mo Example/ })).toHaveCount(0);
  await manager.getByRole("link", { name: "Add someone" }).click();
  await expect(manager.getByRole("radio").filter({ visible: true })).toHaveCount(3);
  await field(manager, "Name").fill("Dee Example");
  await field(manager, "Email").fill("dee@tessma.example.test");
  await manager.getByRole("radio", { name: /^Driver/ }).check();
  await manager.getByRole("button", { name: "Create account" }).click();
  await expect(text(manager, "Account created.")).toBeVisible();

  for (const [path, message] of [
    ["/staff/customers", "Only admins can see customers."],
    ["/staff/activity", "Only admins can see the activity log."],
    ["/staff/discounts", "Only admins can see discount codes."],
  ]) {
    await manager.goto(path);
    await expect(text(manager, message)).toBeVisible();
  }

  // The admin sees what they did.
  await admin.getByRole("link", { name: "Back to the team" }).click();
  await admin.getByRole("link", { name: "Mo Example" }).click();
  await admin.getByRole("link", { name: "See what they changed" }).click();
  await expect(admin.getByRole("list", { name: "Activity, newest first" })).toContainText("Dee Example");

  expect([...adminProblems, ...managerProblems, ...customerProblems, ...approverProblems]).toEqual([]);
});

test("a brand sub-manager looks after one brand in one kitchen, and has two pages", async ({ browser }) => {
  const { page: admin, problems: adminProblems } = await openWindow(browser);
  const { page: bea, problems: beaProblems } = await openWindow(browser);
  const { page: customer, problems: customerProblems } = await openWindow(browser);

  await admin.goto("/staff/sign-in");
  await signIn(admin, "admin@tessma.example.test", password("BROWSER_TEST_ADMIN_PASSWORD"));
  await admin.getByRole("link", { name: "Team", exact: true }).click();
  await admin.getByRole("link", { name: "Add someone" }).click();
  await field(admin, "Name").fill("Bea Example");
  await field(admin, "Email").fill("bea@tessma.example.test");
  await admin.getByRole("radio", { name: /^Brand sub-manager/ }).check();
  await expect(field(admin, "Kitchen")).toHaveValue(/.+/); // there is only one
  await admin.getByRole("button", { name: "Create account" }).click();
  await expect(text(admin, "Choose a brand.")).toBeVisible();
  await expect(admin.getByRole("radio", { name: /^Brand sub-manager/ })).toBeChecked();
  await field(admin, "Brand").selectOption({ label: "BUNMOB" });
  await admin.getByRole("button", { name: "Create account" }).click();
  const temporary = (await text(admin, /^([a-z2-9]{4}-){3}[a-z2-9]{4}$/).textContent()) ?? "";
  await admin.getByRole("link", { name: "Back to the team" }).click();
  await expect(text(admin, "Altrincham Kitchen · BUNMOB")).toBeVisible();

  await bea.goto("/staff/sign-in");
  await signIn(bea, "bea@tessma.example.test", temporary);
  const own = `own-${temporary}`;
  await field(bea, "Current password").fill(temporary);
  await field(bea, "New password").fill(own);
  await field(bea, "New password again").fill(own);
  await bea.getByRole("button", { name: "Save password" }).click();
  await expect(bea.getByRole("heading", { name: "BUNMOB · Altrincham Kitchen" })).toBeVisible();
  await expect(bea.getByRole("navigation", { name: "Staff" }).getByRole("link")).toHaveText(["Sold out", "Sales"]);
  await expect(bea.getByRole("button", { name: /price/i }).filter({ visible: true })).toHaveCount(0);

  await bea.getByRole("button", { name: "Mark sold out: Classic Smash Burger" }).click();
  await expect(bea.getByRole("button", { name: "Back on the menu: Classic Smash Burger" })).toBeVisible();
  await customer.goto("/order/altrincham/bunmob");
  await expect(customer.getByRole("button", { name: "Add Classic Smash Burger" })).toHaveCount(0);
  await bea.getByRole("button", { name: "Back on the menu: Classic Smash Burger" }).click();
  await expect(bea.getByRole("button", { name: "Mark sold out: Classic Smash Burger" })).toBeVisible();
  await customer.reload();
  await expect(customer.getByRole("button", { name: "Add Classic Smash Burger" })).toBeVisible();

  await bea.getByRole("link", { name: "Sales", exact: true }).click();
  await expect(text(bea, "Only the dishes of BUNMOB at Altrincham Kitchen, without delivery fees.")).toBeVisible();
  await expect(bea.getByRole("heading", { name: "By brand" })).toHaveCount(0);

  // Every other page leads back to their own.
  for (const path of ["/staff", "/staff/orders", "/staff/kitchen", "/staff/team", "/staff/customers", "/staff/deliveries"]) {
    await bea.goto(path);
    await expect(bea.getByRole("heading", { name: "BUNMOB · Altrincham Kitchen" })).toBeVisible();
  }

  expect([...adminProblems, ...beaProblems, ...customerProblems]).toEqual([]);
});

test("a customer asks for catering and an admin follows it up", async ({ browser }) => {
  const { page: customer, problems: customerProblems } = await openWindow(browser);
  const { page: admin, problems: adminProblems } = await openWindow(browser);

  await customer.goto("/order");
  await customer.getByRole("link", { name: "Catering for an event" }).click();
  await expect(customer.getByRole("heading", { name: "Catering for your event" })).toBeVisible();
  await field(customer, "Where is it?").fill("Village hall, Testville");
  await field(customer, "Number of guests").fill("lots");
  await customer.getByRole("button", { name: "Send enquiry" }).click();
  await expect(text(customer, "Choose the kind of event.")).toBeVisible();
  await expect(text(customer, "Enter 1 to 5000.")).toBeVisible();
  await expect(field(customer, "Where is it?")).toHaveValue("Village hall, Testville");

  const year = new Date().getFullYear() + 1;
  await field(customer, "Kind of event").selectOption({ label: "Wedding" });
  await field(customer, "Date").fill(`${year}-08-01`);
  await field(customer, "Number of guests").fill("80");
  await field(customer, "Budget in pounds (optional)").fill("1,200");
  await field(customer, "Allergies and dietary needs (optional)").fill("6 vegan");
  await field(customer, "Name").fill("Demo Customer");
  await field(customer, "Phone number").fill("07700 900123");
  await field(customer, "Email").fill("demo@example.com");
  await customer.getByRole("button", { name: "Send enquiry" }).click();
  await expect(customer.getByRole("heading", { name: /we’ve got your enquiry/ })).toBeVisible();
  const reference = (await text(customer, /^[0-9A-F]{6}$/).textContent()) ?? "";

  await admin.goto("/staff/sign-in");
  await signIn(admin, "admin@tessma.example.test", password("BROWSER_TEST_ADMIN_PASSWORD"));
  await admin.getByRole("link", { name: "Catering", exact: true }).click();
  await expect(admin.getByRole("heading", { name: "Catering enquiries" })).toBeVisible(); // the Overview links to the enquiry too
  await admin.getByRole("link", { name: reference }).click();
  await expect(admin.getByRole("heading", { name: `Enquiry ${reference}` })).toBeVisible();
  await expect(text(admin, "£1,200.00")).toBeVisible();
  await expect(text(admin, "6 vegan")).toBeVisible();
  await expect(text(admin, "Nobody has followed this up yet.")).toBeVisible();
  await field(admin, "Note").fill("Called, wants a quote.");
  await admin.getByRole("button", { name: "Save update" }).click();
  await expect(text(admin, "Saved.")).toBeVisible();
  await expect(admin.getByRole("listitem").filter({ hasText: "Called, wants a quote.", visible: true })).toContainText("Contacted");
  await expect(field(admin, "Note")).toHaveValue("");
  await admin.getByRole("button", { name: "Save update" }).click();
  await expect(text(admin, "Write a note, or choose another status.")).toBeVisible();
  await field(admin, "Status").selectOption({ label: "Going ahead" });
  await admin.getByRole("button", { name: "Save update" }).click();
  await expect(admin.getByRole("listitem").filter({ hasText: "Going ahead", visible: true })).toBeVisible();
  await admin.getByRole("link", { name: "Catering enquiries" }).click();
  await expect(text(admin, "No enquiries to follow up")).toBeVisible();
  await admin.getByRole("link", { name: "Finished", exact: true }).click();
  await expect(admin.getByRole("link", { name: reference }).filter({ visible: true })).toBeVisible();

  expect([...customerProblems, ...adminProblems]).toEqual([]);
});

test("an admin makes a discount code, and it works until it is switched off", async ({ browser }) => {
  const { page: admin, problems: adminProblems } = await openWindow(browser);
  const { page: customer, problems: customerProblems } = await openWindow(browser);

  await test.step("the admin creates it", async () => {
    await admin.goto("/staff/sign-in");
    await signIn(admin, "admin@tessma.example.test", password("BROWSER_TEST_ADMIN_PASSWORD"));
    await admin.getByRole("link", { name: "Discounts", exact: true }).click();
    await admin.getByRole("link", { name: "Add a code" }).click();
    await field(admin, "Code").fill("test10");
    await field(admin, "Kind of discount").selectOption({ label: "Fixed amount" });
    await field(admin, "Pounds off").fill("5");
    await field(admin, "Minimum spend in pounds").fill("5");
    await field(admin, "First day").fill("2026-01-01");
    await admin.getByRole("button", { name: "Create code" }).click();
    await expect(text(admin, "This must be more than the discount.")).toBeVisible();
    await expect(field(admin, "Code")).toHaveValue("test10");
    await field(admin, "Kind of discount").selectOption({ label: "Percentage" });
    await field(admin, "Percent off").fill("10");
    await field(admin, "Each customer may use it").selectOption({ label: "As often as they like" });
    await admin.getByRole("button", { name: "Create code" }).click();
    await expect(admin.getByRole("link", { name: "TEST10" }).filter({ visible: true })).toBeVisible();
    await expect(text(admin, "10% off orders from £5.00")).toBeVisible();
    // A new code can be used once per customer, unless the admin chooses otherwise.
    await admin.getByRole("link", { name: "Add a code" }).click();
    await field(admin, "Code").fill("once20");
    await field(admin, "Percent off").fill("20");
    await field(admin, "First day").fill("2026-01-01");
    await admin.getByRole("button", { name: "Create code" }).click();
    await expect(text(admin, "Once per customer, signed in")).toBeVisible();
  });

  const total = customer.getByRole("button", { name: /^Place order/ });
  await test.step("a customer pays less with it", async () => {
    await customer.goto("/order/altrincham/biryanism");
    await customer.getByRole("button", { name: "Add Chicken Dum Biryani" }).click();
    await customer.getByRole("dialog").getByRole("button", { name: /^Add 1/ }).click();
    await customer.getByRole("link", { name: /View basket/ }).click();
    await field(customer, "Discount code").fill("wrong");
    await customer.getByRole("button", { name: "Use code" }).click();
    await expect(field(customer, "Discount code")).toHaveAttribute("aria-invalid", "true");
    await field(customer, "Discount code").fill("once20");
    await customer.getByRole("button", { name: "Use code" }).click();
    await expect(customer.getByRole("main").getByRole("link", { name: "Sign in", exact: true })).toHaveAttribute("href", /sign-in\?next=.*basket/);
    await field(customer, "Discount code").fill("test10");
    await customer.getByRole("button", { name: "Use code" }).click();
    await expect(customer.getByRole("button", { name: "Remove code TEST10" })).toBeFocused();
    await expect(text(customer, "Discount (TEST10)")).toBeVisible();
    await customer.getByRole("link", { name: "Go to checkout" }).click();
    await expect(text(customer, "Discount (TEST10)")).toBeVisible();
    await field(customer, "Name").fill("Demo Customer");
    await field(customer, "Phone number").fill("07700 900123");
    const times = customer.getByLabel(/^Collect from/).filter({ visible: true });
    await times.selectOption((await times.locator("option").last().getAttribute("value")) ?? "");
    const price = /£[\d.]+/.exec((await total.textContent()) ?? "")?.[0] ?? "";
    await total.click();
    await expect(customer.getByRole("heading", { name: "Order placed" })).toBeVisible();
    await expect(text(customer, "Discount (TEST10)")).toBeVisible();
    await expect(text(customer, price)).toBeVisible();
  });

  await test.step("staff see it on the order, and switching it off stops it", async () => {
    await admin.reload();
    await expect(text(admin, /^Used by 1 order,/)).toBeVisible();
    await admin.getByRole("link", { name: "Orders", exact: true }).click();
    await admin.getByRole("table").getByRole("link").first().click();
    await expect(text(admin, "Discount (TEST10)")).toBeVisible();
    await admin.getByRole("link", { name: "Discounts", exact: true }).click();
    await admin.getByRole("link", { name: "TEST10" }).filter({ visible: true }).click();
    await admin.getByLabel("Customers can use this code").uncheck();
    await admin.getByRole("button", { name: "Save changes" }).click();
    await expect(text(admin, "Switched off")).toBeVisible();

    await customer.goto("/order/altrincham/biryanism");
    await customer.getByRole("button", { name: "Add Chicken Dum Biryani" }).click();
    await customer.getByRole("dialog").getByRole("button", { name: /^Add 1/ }).click();
    await customer.getByRole("link", { name: /View basket/ }).click();
    await expect(field(customer, "Discount code")).toHaveValue(""); // forgotten after the order
    await field(customer, "Discount code").fill("TEST10");
    await customer.getByRole("button", { name: "Use code" }).click();
    await expect(field(customer, "Discount code")).toHaveAttribute("aria-invalid", "true");
    await expect(customer.getByRole("link", { name: "Go to checkout" })).toBeVisible();
  });

  await test.step("the activity log says who did what", async () => {
    await admin.getByRole("link", { name: "Activity", exact: true }).click();
    const entry = (hasText: string) => admin.getByRole("listitem").filter({ hasText, visible: true });
    await expect(entry("Added discount code TEST10")).toContainText("Value: 10%");
    await expect(entry("Added discount code TEST10")).toContainText("Demo Admin");
    await expect(entry("Changed discount code TEST10")).toContainText("Active: No");
    await expect(entry("Signed in")).toHaveCount(0);
    await field(admin, "What").selectOption({ label: "Sign-ins" });
    await admin.getByRole("button", { name: "Show", exact: true }).click();
    await expect(entry("Signed in").first()).toBeVisible();
    await expect(entry("TEST10")).toHaveCount(0);
    await expect(field(admin, "What")).toHaveValue("sign_ins");
  });

  expect([...adminProblems, ...customerProblems]).toEqual([]);
});

test("a customer makes an account at checkout and finds the order there", async ({ browser }) => {
  const { page: customer, problems } = await openWindow(browser);
  const email = "sam.browser-test@example.com";
  const secret = randomBytes(18).toString("base64url"); // used in this run only
  let reference = "";

  await test.step("signs up on the way to paying; the basket is still there", async () => {
    await customer.goto("/order/altrincham/biryanism");
    await customer.getByRole("button", { name: "Add Chicken Dum Biryani" }).click();
    await customer.getByRole("dialog").getByRole("button", { name: /^Add 1/ }).click();
    await customer.getByRole("link", { name: /View basket/ }).click();
    await customer.getByRole("link", { name: "Go to checkout" }).click();
    await customer.getByRole("link", { name: "Sign in", exact: true }).filter({ visible: true }).click();
    await expect(customer.getByRole("heading", { name: "Welcome back" })).toBeVisible();
    await customer.getByRole("link", { name: "Carry on as a guest" }).filter({ visible: true }).click();
    await expect(customer.getByRole("heading", { name: "Checkout" })).toBeVisible();
    await customer.getByRole("link", { name: "Sign in", exact: true }).filter({ visible: true }).click();
    await customer.getByRole("link", { name: "Create an account" }).filter({ visible: true }).click();
    await field(customer, "Name").fill("Sam Example");
    await field(customer, "Email").fill(email);
    await field(customer, "Password").fill("too short");
    await customer.getByRole("button", { name: "Show password" }).filter({ visible: true }).click();
    await expect(field(customer, "Password")).toHaveAttribute("type", "text");
    await customer.getByRole("button", { name: "Create account" }).click();
    await expect(text(customer, "Use at least 12 characters.")).toBeVisible();
    await expect(field(customer, "Email")).toHaveValue(email);
    await expect(field(customer, "Password")).toHaveValue("");
    await field(customer, "Password").fill(secret);
    await customer.getByRole("button", { name: "Create account" }).click();
    await expect(customer.getByRole("heading", { name: "Checkout" })).toBeVisible();
    await expect(text(customer, /You’re signed in/)).toBeVisible();
    await expect(field(customer, "Name")).toHaveValue("Sam Example");
  });

  await test.step("the order is in the account", async () => {
    await field(customer, "Phone number").fill("07700 900123");
    const times = customer.getByLabel(/^Collect from/).filter({ visible: true });
    await times.selectOption((await times.locator("option").last().getAttribute("value")) ?? "");
    await customer.getByRole("button", { name: /^Place order/ }).click();
    await expect(customer.getByRole("heading", { name: "Order placed" })).toBeVisible();
    reference = (await text(customer, /^[0-9A-F]{6}$/).textContent()) ?? "";
    await customer.getByRole("link", { name: "Your account" }).filter({ visible: true }).click();
    await expect(customer.getByRole("heading", { name: "Hello, Sam Example" })).toBeVisible();
    await expect(customer.getByRole("listitem").filter({ hasText: `Order ${reference}`, visible: true })).toContainText("1 × Chicken Dum Biryani");
  });

  await test.step("saves details; staff pages stay closed; signing out hides everything", async () => {
    await field(customer, "Phone number (optional)").fill("07700 900123");
    await field(customer, "Day").selectOption("5");
    await customer.getByRole("button", { name: "Save details" }).click();
    await expect(text(customer, "Choose a month too, or no day.")).toBeVisible();
    await field(customer, "Month").selectOption({ label: "June" });
    await customer.getByRole("button", { name: "Save details" }).click();
    await expect(text(customer, "Details saved.")).toBeVisible();
    await customer.goto("/staff");
    await expect(customer.getByRole("heading", { name: "Staff sign-in" })).toBeVisible();
    await customer.goto("/account");
    await expect(field(customer, "Month")).toHaveValue("6");
    await customer.getByRole("button", { name: "Sign out" }).click();
    await expect(customer.getByRole("heading", { name: "Welcome back" })).toBeVisible();
    await customer.goto("/account");
    await expect(customer.getByRole("heading", { name: "Welcome back" })).toBeVisible();
    await expect(customer.getByText(reference)).toHaveCount(0);
  });

  await test.step("signs in again and deletes the account", async () => {
    await signIn(customer, email, secret);
    await expect(customer.getByRole("link", { name: `Order ${reference}` })).toBeVisible();
    await text(customer, "Delete account").click();
    await field(customer, "Your password").fill("not my password");
    await customer.getByRole("button", { name: "Delete my account" }).click();
    await expect(text(customer, "That isn’t your current password.")).toBeVisible();
    await field(customer, "Your password").fill(secret);
    await customer.getByRole("button", { name: "Delete my account" }).click();
    await expect(customer.getByRole("heading", { name: "Your account is deleted" })).toBeVisible();
    await customer.goto("/account/sign-in");
    await signIn(customer, email, secret);
    await expect(text(customer, "Email or password is incorrect.")).toBeVisible();
  });

  expect(problems).toEqual([]);
});

test("a customer earns points, uses them, and loses them when the order is undone", async ({ browser, playwright }) => {
  const { page: admin, problems: adminProblems } = await openWindow(browser);
  const { page: customer, problems: customerProblems } = await openWindow(browser);
  // The kitchen's own steps are clicked through in the first test; here they go straight to the API.
  const api = await playwright.request.newContext({ baseURL: "http://localhost:4100" });
  const signedIn = await api.post("/v1/auth/sign-in", { data: { email: "admin@tessma.example.test", password: password("BROWSER_TEST_ADMIN_PASSWORD") } });
  const headers = { Authorization: `Bearer ${(await signedIn.json()).data.token}` };
  const kitchen = async (orderId: string, step: string, data: object = {}) => expect((await api.post(`/v1/orders/${orderId}/${step}`, { headers, data })).status()).toBe(200);
  const orderId = () => new URL(customer.url()).pathname.split("/").pop() ?? "";
  const account = () => customer.getByRole("link", { name: "Your account" }).filter({ visible: true }).click();
  const goToCheckout = async () => {
    await customer.goto("/order/altrincham/biryanism");
    await customer.getByRole("button", { name: "Add Chicken Dum Biryani" }).click(); // £10.95
    await customer.getByRole("dialog").getByRole("button", { name: /^Add 1/ }).click();
    await customer.getByRole("link", { name: /View basket/ }).click();
    await expect(text(customer, /^You’ll earn \d+ points with this order\./)).toBeVisible();
    await customer.getByRole("link", { name: "Go to checkout" }).click();
    const times = customer.getByLabel(/^Collect from/).filter({ visible: true });
    await times.selectOption((await times.locator("option").last().getAttribute("value")) ?? "");
    await field(customer, "Phone number").fill("07700 900123");
  };
  let first = "";

  await test.step("an admin sets the rules", async () => {
    await admin.goto("/staff/sign-in");
    await signIn(admin, "admin@tessma.example.test", password("BROWSER_TEST_ADMIN_PASSWORD"));
    await admin.getByRole("link", { name: "Loyalty", exact: true }).click();
    await expect(field(admin, "Points for every £1 spent")).toHaveValue("10");
    await field(admin, "Every how many orders").fill("2");
    await field(admin, "Regulars: percent off").fill("lots");
    await admin.getByRole("button", { name: "Save rules" }).click();
    await expect(text(admin, "Enter 0 to 50.")).toBeVisible();
    await expect(field(admin, "Every how many orders")).toHaveValue("2");
    await field(admin, "Regulars: percent off").fill("5");
    await admin.getByRole("button", { name: "Save rules" }).click();
    await expect(text(admin, "Loyalty rules saved.")).toBeVisible();
  });

  await test.step("a collected order gives points", async () => {
    await customer.goto("/account/sign-up");
    await field(customer, "Name").fill("Priya Example");
    await field(customer, "Email").fill("priya.browser-test@example.com");
    await field(customer, "Password").fill(randomBytes(18).toString("base64url"));
    await customer.getByRole("button", { name: "Create account" }).click();
    await expect(text(customer, /^0 points$/)).toBeVisible();
    await expect(text(customer, "1 more order, and the one after gets 5% off.")).toBeVisible();
    await goToCheckout();
    await expect(customer.getByRole("checkbox", { name: /^Use/ })).toHaveCount(0);
    await customer.getByRole("button", { name: "Place order · £10.95" }).click();
    await expect(text(customer, "You’ll earn 109 points when you collect it.")).toBeVisible();
    first = orderId();
    const { data } = await (await api.get(`/v1/orders/${first}`, { headers })).json();
    await kitchen(first, "accept");
    await kitchen(first, "prep", { lineIds: data.lines.map((l: { id: string }) => l.id), to: "ready" });
    await kitchen(first, "complete");
    await expect(text(customer, "You earned 109 points.")).toBeVisible();
    await account();
    await expect(text(customer, /^109 points$/)).toBeVisible();
    await expect(text(customer, "You can use 100 points at checkout for £0.50 off.")).toBeVisible();
    await expect(text(customer, "Your next order gets 5% off, like every 2nd one.")).toBeVisible();
  });

  await test.step("the second order gets the offer by itself, and points if they choose", async () => {
    await goToCheckout();
    await expect(text(customer, "Loyalty offer (5%)")).toBeVisible();
    await expect(customer.getByRole("button", { name: "Place order · £10.41" })).toBeVisible(); // 1095 − 54
    await customer.getByRole("checkbox", { name: /^Use 100 points/ }).check();
    await expect(field(customer, "Phone number")).toHaveValue("07700 900123");
    await customer.getByRole("button", { name: "Place order · £9.91" }).click();
    await expect(customer.getByRole("heading", { name: "Order placed" })).toBeVisible();
    await expect(text(customer, "Rewards")).toBeVisible();
    await account();
    await expect(text(customer, /^9 points$/)).toBeVisible();
  });

  await test.step("undoing the first order takes its points back", async () => {
    await kitchen(first, "undo", { step: "complete" });
    await customer.reload();
    await expect(text(customer, /^-100 points$/)).toBeVisible();
    await expect(text(customer, /^You’re below zero/)).toBeVisible();
  });

  await api.dispose();
  expect([...adminProblems, ...customerProblems]).toEqual([]);
});

test("the kitchen cancels an order and the customer gets the money back", async ({ browser }) => {
  const { page: staff, problems: staffProblems } = await openWindow(browser);
  const { page: customer, problems: customerProblems } = await openWindow(browser);
  let reference = "";
  const ticket = () => staff.getByRole("article", { name: `Order ${reference}` });

  await test.step("an order is being cooked", async () => {
    await customer.goto("/order/altrincham/biryanism");
    await customer.getByRole("button", { name: "Add Chicken Dum Biryani" }).click(); // £10.95
    await customer.getByRole("dialog").getByRole("button", { name: /^Add 1/ }).click();
    await customer.getByRole("link", { name: /View basket/ }).click();
    await customer.getByRole("link", { name: "Go to checkout" }).click();
    await field(customer, "Name").fill("Demo Customer");
    await field(customer, "Phone number").fill("07700 900123");
    await customer.getByRole("button", { name: "Place order · £10.95" }).click();
    await expect(customer.getByRole("heading", { name: "Order placed" })).toBeVisible();
    reference = (await text(customer, /^[0-9A-F]{6}$/).textContent()) ?? "";
    await staff.goto("/staff/sign-in");
    await signIn(staff, "admin@tessma.example.test", password("BROWSER_TEST_ADMIN_PASSWORD"));
    await staff.getByRole("link", { name: "Kitchen", exact: true }).click();
    await ticket().getByRole("button", { name: /^Accept/ }).click();
    await expect(customer.getByRole("heading", { name: "Order accepted" })).toBeVisible();
  });

  await test.step("staff give it a later time, and the customer sees it with the first one", async () => {
    await more(staff, reference);
    await staff.getByRole("button", { name: "Change the time" }).click();
    const choice = staff.getByRole("button", { name: /^Ready at/ }).first();
    const time = (await choice.textContent())?.replace("Ready at ", "") ?? "";
    await choice.click();
    await expect(ticket()).toContainText(time);
    await expect(text(customer, /The kitchen is busy.* We first said/)).toBeVisible();
    await expect(text(customer, `Collect at ${time}`)).toBeVisible(); // the card below says the same
  });

  await test.step("staff cancel it, after being asked for a reason", async () => {
    await more(staff, reference);
    await staff.getByRole("link", { name: "Cancel the order…" }).click();
    await staff.getByRole("button", { name: "Cancel and refund £10.95" }).click();
    await expect(text(staff, "Choose a reason.")).toBeVisible();
    await staff.getByLabel("Sold out").check();
    await staff.getByRole("button", { name: "Cancel and refund £10.95" }).click();
    await expect(text(staff, "£10.95 refunded (simulated).")).toBeVisible();
    await expect(text(staff, /^Refunded \(simulated\)$/)).toBeVisible();
    await expect(staff.getByRole("button", { name: /^Cancel/ })).toHaveCount(0);
  });

  await test.step("the customer sees why, and the refund, without reloading", async () => {
    await expect(customer.getByRole("heading", { name: "Order cancelled" })).toBeVisible();
    await expect(text(customer, "Sorry, something you ordered has sold out.")).toBeVisible();
    await expect(text(customer, "We’ve refunded £10.95.")).toBeVisible();
    await expect(text(customer, "Say this code when you collect")).toHaveCount(0);
  });

  await test.step("the kitchen is told to stop", async () => {
    await staff.getByRole("link", { name: "Kitchen", exact: true }).click();
    await expect(text(staff, new RegExp(`Cancelled, stop cooking: .*${reference}`))).toBeVisible();
    await expect(ticket()).toHaveCount(0);
  });

  expect([...staffProblems, ...customerProblems]).toEqual([]);
});

test("a customer cancels an order themselves, and asks the kitchen once it is accepted", async ({ browser }) => {
  const { page: customer, problems } = await openWindow(browser);
  const { page: friend } = await openWindow(browser);
  const { page: staff, problems: staffProblems } = await openWindow(browser);
  let reference = "";
  const ticket = () => staff.getByRole("article", { name: `Order ${reference}` });
  const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).filter({ visible: true });
  const order = async () => {
    await customer.goto("/order/altrincham/biryanism");
    await customer.getByRole("button", { name: "Add Chicken Dum Biryani" }).click();
    await customer.getByRole("dialog").getByRole("button", { name: /^Add 1/ }).click();
    await expect(customer.getByRole("link", { name: /View basket/ })).toContainText("1 item");
    await customer.goto("/order/altrincham/checkout");
    await customer.getByLabel("Name").fill("Demo Customer");
    await customer.getByLabel("Phone number").fill("07700 900123");
    const times = customer.getByLabel(/^Collect from/);
    await times.selectOption((await times.locator("option").last().getAttribute("value")) ?? "");
    await customer.getByRole("button", { name: /^Place order/ }).click();
    await expect(customer.getByRole("heading", { name: "Order placed" })).toBeVisible();
    reference = (await text(customer, /^[0-9A-F]{6}$/).textContent()) ?? "";
  };

  await staff.goto("/staff/kitchen");
  await signIn(staff, "kitchen@tessma.example.test", password("BROWSER_TEST_KITCHEN_PASSWORD"));
  await staff.getByRole("link", { name: "Kitchen", exact: true }).click();
  await expect(staff.getByRole("navigation", { name: "Stations" })).toBeVisible();

  await test.step("before the kitchen accepts, one tap and a yes cancel it", async () => {
    await order();
    await expect(ticket()).toBeVisible();
    await button(customer, "Cancel my order").click();
    await button(customer, "Keep my order").click();
    await button(customer, "Cancel my order").click();
    await button(customer, "Yes, cancel my order").click();
    await expect(customer.getByRole("heading", { name: "Order cancelled" })).toBeVisible();
    await expect(text(customer, /^We’ve refunded £/)).toBeVisible();
    await expect(ticket()).toHaveCount(0);
  });

  await test.step("a friend with the link can look, but not cancel", async () => {
    await order();
    await friend.goto(customer.url());
    await expect(friend.getByRole("heading", { name: "Order placed" })).toBeVisible();
    await expect(button(customer, "Cancel my order")).toBeVisible();
    await expect(button(friend, "Cancel my order")).toHaveCount(0);
  });

  await test.step("once accepted they ask, and the kitchen says no", async () => {
    await ticket().getByRole("button", { name: /^Accept/ }).click();
    await expect(customer.getByRole("link", { name: "Call 0161 496 0100, the kitchen" })).toBeVisible();
    await button(customer, "Ask to cancel").click();
    await button(customer, "Ask the kitchen").click();
    await expect(text(customer, "Tell the kitchen why.")).toBeVisible();
    await field(customer, "Why do you want to cancel?").fill("I chose the wrong day.");
    await button(customer, "Ask the kitchen").click();
    await expect(customer.getByRole("heading", { name: "You asked to cancel" })).toBeVisible();
    await expect(ticket()).toContainText("I chose the wrong day.");
    await ticket().getByRole("button", { name: /^Answer/ }).click();
    await button(staff, "No, keep the order").click();
    await expect(customer.getByRole("heading", { name: "Your order goes on" })).toBeVisible();
    await expect(ticket()).not.toContainText("wants to cancel");
  });

  await test.step("the next time the kitchen says yes", async () => {
    await order();
    await ticket().getByRole("button", { name: /^Accept/ }).click();
    await button(customer, "Ask to cancel").click();
    await field(customer, "Why do you want to cancel?").fill("Ordered twice by mistake.");
    await button(customer, "Ask the kitchen").click();
    await ticket().getByRole("button", { name: /^Answer/ }).click();
    await button(staff, "Yes, cancel and refund").click();
    await expect(customer.getByRole("heading", { name: "Order cancelled" })).toBeVisible();
    await expect(text(customer, /^It was cancelled because you asked us to/)).toBeVisible();
  });
  expect([...problems, ...staffProblems]).toEqual([]);
});

test("a customer has an order delivered", async ({ browser }) => {
  const { page: staff, problems: staffProblems } = await openWindow(browser);
  const { page: customer, problems: customerProblems } = await openWindow(browser);
  const { page: driver, problems: driverProblems } = await openWindow(browser);
  await driver.setViewportSize({ width: 390, height: 844 }); // a phone
  let reference = "";
  const ticket = () => staff.getByRole("article", { name: `Order ${reference}` });
  const delivery = () => driver.getByRole("article", { name: `Order ${reference}` });
  const chooseDelivery = async () => {
    await customer.getByRole("link", { name: "Go to checkout" }).click();
    await customer.getByRole("radio", { name: "Deliver it to me" }).check();
    await field(customer, "Postcode").fill("wa141ab");
  };

  await test.step("one biryani is below the minimum, two are enough", async () => {
    await customer.goto("/order/altrincham/biryanism");
    await customer.getByRole("button", { name: "Add Chicken Dum Biryani" }).click(); // £10.95
    await customer.getByRole("dialog").getByLabel("Note for the kitchen (optional)").fill("less spicy");
    await customer.getByRole("dialog").getByRole("button", { name: /^Add 1/ }).click();
    await customer.getByRole("link", { name: /View basket/ }).click();
    await chooseDelivery();
    await expect(text(customer, "Add £1.05 more for delivery. The minimum for WA14 1AB is £12.00.").first()).toBeVisible();
    await expect(customer.getByRole("button", { name: /^Place order/ })).toBeDisabled();
    await customer.getByRole("link", { name: "Back to your basket" }).click();
    await customer.getByRole("button", { name: "Increase quantity of Chicken Dum Biryani" }).filter({ visible: true }).click();
    await customer.getByRole("button", { name: /^Change note/ }).click();
    await field(customer, "Note for the kitchen: Chicken Dum Biryani").fill("less spicy, no onions");
    await customer.getByRole("button", { name: "Save note" }).click();
    await expect(text(customer, "Note: less spicy, no onions")).toBeVisible();
    await chooseDelivery();
    await expect(text(customer, "£1.99 delivery to WA14 1AB.")).toBeVisible();
  });

  await test.step("the order has the fee, but its page doesn't show the address", async () => {
    await field(customer, "Name").fill("Demo Customer");
    await field(customer, "Phone number").fill("07700 900123");
    await field(customer, "Address").fill("2 Example Road");
    await field(customer, "Town or city").fill("Altrincham");
    await field(customer, "Note for the driver (optional)").fill("Ring the bell twice");
    await customer.getByRole("checkbox", { name: "Someone eating this has a food allergy" }).check();
    await customer.getByRole("button", { name: "Increase quantity of cutlery sets" }).click();
    await customer.getByRole("checkbox", { name: "Add napkins" }).check();
    await customer.getByRole("button", { name: "Place order · £23.89" }).click();
    await expect(text(customer, "Write what the allergy is.")).toBeVisible();
    await field(customer, "What are they allergic to?").fill("Peanuts");
    await customer.getByRole("button", { name: "Place order · £23.89" }).click();
    await expect(customer.getByRole("heading", { name: "Order placed" })).toBeVisible();
    await expect(text(customer, /^Arrives \d\d:\d\d–\d\d:\d\d, /)).toBeVisible();
    await expect(text(customer, /2 Example Road|Peanuts|Ring the bell|no onions/)).toHaveCount(0);
    reference = (await text(customer, /^[0-9A-F]{6}$/).textContent()) ?? "";
  });

  await test.step("the kitchen cooks it", async () => {
    await staff.goto("/staff/sign-in");
    await signIn(staff, "admin@tessma.example.test", password("BROWSER_TEST_ADMIN_PASSWORD"));
    await staff.getByRole("link", { name: "Kitchen", exact: true }).click();
    await expect(ticket()).toContainText("Allergy: Peanuts");
    await expect(ticket()).toContainText("Note: less spicy, no onions");
    await expect(ticket()).toContainText("Pack: 1 cutlery set and napkins");
    await expect(ticket()).not.toContainText("Ring the bell");
    await ticket().getByRole("button", { name: /^Accept/ }).click();
    await ticket().getByRole("button", { name: /^Allergy read, accept/ }).click();
    await ticket().getByRole("button", { name: /^Ready/ }).click();
    await expect(customer.getByRole("heading", { name: "Ready for the driver" })).toBeVisible();
  });

  await test.step("a driver signs in and only has deliveries", async () => {
    await driver.goto("/staff/sign-in");
    await signIn(driver, "driver@tessma.example.test", password("BROWSER_TEST_DRIVER_PASSWORD"));
    await expect(driver.getByRole("heading", { name: "Deliveries", exact: true })).toBeVisible();
    await expect(driver.getByRole("navigation", { name: "Staff" }).getByRole("link")).toHaveText(["Deliveries"]);
    await driver.goto("/staff/orders");
    await expect(driver.getByRole("heading", { name: "Deliveries", exact: true })).toBeVisible();
    await expect(delivery()).toContainText("WA14 · 2 items");
    await expect(delivery()).not.toContainText("Example Road");
  });

  await test.step("the driver takes it, and nobody is at home", async () => {
    await delivery().getByRole("button", { name: /^Take it/ }).click();
    await expect(delivery()).toContainText("2 Example Road");
    await expect(delivery()).toContainText("Note: Ring the bell twice");
    await expect(delivery()).not.toContainText("Peanuts");
    await expect(delivery().getByRole("link", { name: /^Open map/ })).toHaveAttribute("href", /2\+Example\+Road/);
    await expect(customer.getByRole("heading", { name: "On its way" })).toBeVisible();
    await expect(ticket()).toContainText("Driver: Demo Driver");
    await delivery().getByRole("button", { name: /^Couldn’t deliver/ }).click();
    await delivery().getByRole("radio", { name: "Nobody came to the door" }).check();
    await delivery().getByRole("button", { name: "Give it back to the kitchen" }).click();
    await expect(delivery()).not.toContainText("Example Road");
    await expect(ticket()).toContainText("Brought back: Nobody came to the door");
    const overview = await staff.context().newPage(); // the kitchen screen stays open
    await overview.goto("/staff");
    const line = overview.getByRole("listitem").filter({ hasText: `Order ${reference}` });
    await expect(line).toContainText("Brought back");
    await expect(line).toContainText("Nobody came to the door");
    await overview.close();
  });

  await test.step("the kitchen can send it out itself, and take that back", async () => {
    await ticket().getByRole("button", { name: /^Sent out/ }).click();
    await expect(delivery()).toHaveCount(0);
    await more(staff, reference);
    await staff.getByRole("button", { name: "Undo “sent out”" }).click();
    await expect(delivery()).toBeVisible();
  });

  await test.step("the driver takes it again, and they write to each other", async () => {
    await expect(customer.getByRole("group", { name: "Your driver" })).toHaveCount(0);
    await delivery().getByRole("button", { name: /^Take it/ }).click();
    const log = customer.getByRole("log", { name: "Messages with your driver" });
    await expect(log).toContainText("No messages yet.");
    await customer.getByLabel("Your message").fill("The blue door, please");
    await customer.getByRole("button", { name: "Send", exact: true }).click();
    await expect(log).toContainText("The blue door, please");
    await expect(customer.getByLabel("Your message")).toHaveValue("");
    await expect(delivery()).toContainText("New message");
    await expect(delivery().getByRole("log")).toContainText("The blue door, please");
    await delivery().getByRole("button", { name: "I’m outside." }).click();
    await expect(delivery()).not.toContainText("New message");
    await expect(log).toContainText("I’m outside.");
  });

  await test.step("the driver delivers it, and an admin can still read the messages", async () => {
    await more(staff, reference);
    await staff.getByRole("link", { name: "See the details" }).click();
    await expect(text(staff, "2 Example Road, Altrincham, WA14 1AB")).toBeVisible();
    await expect(text(staff, "Demo Driver").first()).toBeVisible();
    await expect(text(staff, "The blue door, please")).toBeVisible();
    await staff.getByRole("link", { name: "Kitchen", exact: true }).click();
    await delivery().getByRole("button", { name: /^Delivered/ }).click();
    await driver.getByRole("button", { name: "Yes, delivered" }).click();
    await expect(text(driver, "You have no deliveries")).toBeVisible();
    await expect(customer.getByRole("heading", { name: "Delivered" })).toBeVisible();
    await expect(text(customer, "The blue door, please")).toHaveCount(0);
    await expect(ticket()).toHaveCount(0);
  });

  expect([...staffProblems, ...customerProblems, ...driverProblems]).toEqual([]);
});

test("the kitchen switches online orders off and on, and the customer keeps the basket", async ({ browser }) => {
  const { page: staff, problems: staffProblems } = await openWindow(browser);
  const { page: customer, problems: customerProblems } = await openWindow(browser);
  const off = text(customer, "Not taking orders right now");

  await customer.goto("/order/altrincham/biryanism");
  await customer.getByRole("button", { name: "Add Chicken Dum Biryani" }).click();
  await customer.getByRole("dialog").getByRole("button", { name: /^Add 1/ }).click();
  await customer.getByRole("link", { name: /View basket/ }).click();
  await customer.getByRole("link", { name: "Go to checkout" }).click();
  await customer.getByLabel("Name").fill("Demo Customer");
  await customer.getByLabel("Phone number").fill("07700 900123");

  await staff.goto("/staff/sign-in");
  await signIn(staff, "kitchen@tessma.example.test", password("BROWSER_TEST_KITCHEN_PASSWORD"));
  await staff.getByRole("link", { name: "Kitchen", exact: true }).click();
  await staff.getByRole("button", { name: "Switch orders off" }).click();
  await staff.getByRole("button", { name: "For 20 minutes" }).click();
  await expect(text(staff, "Online orders: off")).toBeVisible();

  // It was still on when this checkout was opened.
  await customer.getByRole("button", { name: /^Place order/ }).click();
  await expect(text(customer, /You haven’t been charged/)).toBeVisible();
  await customer.goto("/order/altrincham/biryanism");
  await expect(off).toBeVisible();
  await expect(customer.getByRole("button", { name: "Add Vegetable Biryani" })).toBeVisible(); // the menu stays
  await customer.getByRole("link", { name: /View basket/ }).click();
  await expect(off).toBeVisible();
  await expect(customer.getByRole("link", { name: "Go to checkout" })).toHaveCount(0);

  await staff.getByRole("button", { name: "Switch orders on" }).click();
  await expect(text(staff, "Online orders: on")).toBeVisible();
  await customer.reload();
  await expect(customer.getByRole("link", { name: "Go to checkout" })).toBeVisible();
  expect([...staffProblems, ...customerProblems]).toEqual([]);
});

test("an admin sets where a kitchen delivers, and customers check their postcode", async ({ browser }) => {
  const { page: admin, problems: adminProblems } = await openWindow(browser);
  const { page: customer, problems: customerProblems } = await openWindow(browser);
  const ask = async (postcode: string) => {
    await field(customer, "Your postcode").fill(postcode);
    await customer.getByRole("button", { name: "Check postcode" }).click();
  };

  await test.step("the areas from the seed answer a customer", async () => {
    await customer.goto("/order/altrincham");
    await ask("WA14");
    await expect(text(customer, "Enter a whole UK postcode, like WA14 1AB.")).toBeVisible();
    await ask("wa141ab");
    await expect(text(customer, "Yes, we deliver to WA14 1AB")).toBeVisible();
    await expect(text(customer, "£1.99 delivery for orders from £12.00. It takes 30–45 minutes.")).toBeVisible();
    await ask("WA4 1AB");
    await expect(text(customer, "Sorry, we don’t deliver to WA4 1AB")).toBeVisible();
  });

  await test.step("an admin adds an area, but not a postcode twice", async () => {
    await admin.goto("/staff/sign-in");
    await signIn(admin, "admin@tessma.example.test", password("BROWSER_TEST_ADMIN_PASSWORD"));
    await admin.getByRole("link", { name: "Locations", exact: true }).click();
    await admin.getByRole("link", { name: /Altrincham/ }).first().click();
    // The last form with these labels is "Add an area"; the ones before it are closed.
    await field(admin, "Area name").fill("Lymm side");
    await field(admin, "Postcode areas").fill("WA4, WA14");
    await field(admin, "Delivery fee (£)").fill("4.50");
    await field(admin, "Minimum order (£)").fill("20");
    await field(admin, "Shortest time (minutes)").fill("50");
    await field(admin, "Longest time (minutes)").fill("70");
    await admin.getByRole("button", { name: "Add area" }).click();
    await expect(text(admin, "WA14 is already in “Near the kitchen”.")).toBeVisible();
    await expect(field(admin, "Delivery fee (£)")).toHaveValue("4.50");
    await field(admin, "Postcode areas").fill("wa4");
    await admin.getByRole("button", { name: "Add area" }).click();
    await expect(text(admin, "“Lymm side” saved.")).toBeVisible();
    await expect(text(admin, "£4.50 delivery · from £20.00 · 50–70 minutes")).toBeVisible();
    await ask("WA4 1AB");
    await expect(text(customer, "Yes, we deliver to WA4 1AB")).toBeVisible();
  });

  await test.step("pausing tells customers, and starting again brings it back", async () => {
    await admin.getByRole("button", { name: "Pause delivery" }).click();
    await expect(text(admin, "Delivery is paused. Customers can still collect.")).toBeVisible();
    await ask("WA14 1AB");
    await expect(text(customer, "Delivery is paused right now")).toBeVisible();
    await customer.reload();
    await expect(text(customer, "Delivery is paused right now. You can still collect your order.")).toBeVisible();
    await admin.getByRole("button", { name: "Start delivery again" }).click();
    await expect(text(admin, "Delivery is on again.")).toBeVisible();
    await admin.getByRole("button", { name: "Remove Lymm side" }).click();
    await expect(text(admin, "Area removed.")).toBeVisible();
    await customer.reload();
    await ask("WA4 1AB");
    await expect(text(customer, "Sorry, we don’t deliver to WA4 1AB")).toBeVisible();
  });

  expect([...adminProblems, ...customerProblems]).toEqual([]);
});

test("staff take orders on the till: a table in cash, and a phone order paid at pickup", async ({ browser }) => {
  const { page: staff, problems } = await openWindow(browser);
  await staff.goto("/staff/till");
  await signIn(staff, "kitchen@tessma.example.test", password("BROWSER_TEST_KITCHEN_PASSWORD"));
  await staff.getByRole("link", { name: "Till", exact: true }).click();
  const button = (name: string | RegExp) => staff.getByRole("button", { name }).filter({ visible: true });
  const ticket = (reference: string) => staff.getByRole("article", { name: `Order ${reference}` });
  /** Sends the order and gives the code to call out. */
  const send = async (name: string | RegExp) => {
    await button(name).click();
    await expect(text(staff, "Sent to the kitchen")).toBeVisible();
    return (await text(staff, /^[0-9A-F]{6}$/).innerText()).trim();
  };
  const cook = async (reference: string) => {
    await staff.getByRole("link", { name: "Kitchen", exact: true }).click();
    await ticket(reference).getByRole("button", { name: /^Accept/ }).click();
    await ticket(reference).getByRole("button", { name: /^Ready/ }).click();
  };

  // Two brands on one order, for a table.
  await button("BUNMOB").click();
  await button(/^Classic Smash Burger/).click();
  await staff.getByRole("dialog").getByLabel("Note for the kitchen (optional)").fill("no onions");
  await staff.getByRole("dialog").getByRole("button", { name: /^Add 1/ }).click();
  await button("BIRYANISM").click();
  await button(/^Cucumber Raita/).click();
  await field(staff, "Table number").fill("12");
  await button("£20.00").click();
  await expect(text(staff, /^Change: £/)).toBeVisible();
  const table = await send("Paid £9.45, send");
  await expect(text(staff, "Change: £10.55")).toBeVisible();
  await cook(table);
  await expect(ticket(table)).toContainText("Table 12");
  await expect(ticket(table)).toContainText("Note: no onions");

  // A phone order can't be handed over before it is paid.
  await staff.getByRole("link", { name: "Till", exact: true }).click();
  await button("New order").click();
  await button("BIRYANISM").click();
  await button(/^Cucumber Raita/).click();
  await staff.getByRole("radio", { name: "Phone" }).filter({ visible: true }).check();
  await field(staff, "Name").fill("Demo Customer");
  await field(staff, "Phone number").fill("07700 900123");
  await staff.getByRole("radio", { name: "Pay at pickup" }).filter({ visible: true }).check();
  const phone = await send("Send to the kitchen");
  await expect(text(staff, "£2.50 to pay at pickup")).toBeVisible();
  await cook(phone);
  await ticket(phone).getByRole("link", { name: /^Take the payment/ }).click();
  await expect(text(staff, "Not paid yet")).toBeVisible();
  await button("Paid by card").click();
  await expect(text(staff, "Paid on the card machine")).toBeVisible();
  await staff.getByRole("link", { name: "Kitchen", exact: true }).click();
  await ticket(phone).getByRole("button", { name: /^Collected/ }).click();
  await expect(ticket(phone)).toHaveCount(0);
  await ticket(table).getByRole("button", { name: /^Served/ }).click();
  await expect(ticket(table)).toHaveCount(0);

  // With automatic accepting on, the next order can be cooked without a tap on Accept.
  await button("Turn on automatic").click();
  await expect(text(staff, "Accepting: automatic")).toBeVisible();
  await staff.getByRole("link", { name: "Till", exact: true }).click();
  await button("New order").click();
  await button("BIRYANISM").click();
  await button(/^Cucumber Raita/).click();
  await staff.getByRole("radio", { name: "Takeaway" }).filter({ visible: true }).check();
  const automatic = await send(/^Paid £2.50, send$/);
  await staff.getByRole("link", { name: "Kitchen", exact: true }).click();
  await expect(ticket(automatic)).toContainText("Accepted");
  await ticket(automatic).getByRole("button", { name: /^Ready/ }).click();
  await ticket(automatic).getByRole("button", { name: /^Collected/ }).click();
  await expect(ticket(automatic)).toHaveCount(0);
  await button("Turn off automatic").click(); // the other tests use this kitchen too
  await expect(text(staff, "Accepting: by hand")).toBeVisible();
  expect(problems).toEqual([]);
});

test("a customer says yes to offers, and an admin finds them and stops the emails", async ({ browser }) => {
  const { page: customer, problems: customerProblems } = await openWindow(browser);
  const { page: admin, problems: adminProblems } = await openWindow(browser);
  const box = (name: RegExp) => customer.getByRole("checkbox", { name });
  let reference = "";

  await test.step("the boxes start empty; the customer ticks one", async () => {
    await customer.goto("/account/sign-up");
    await field(customer, "Name").fill("Olive Example");
    await field(customer, "Email").fill("olive.browser-test@example.com");
    await field(customer, "Password").fill(randomBytes(18).toString("base64url"));
    await expect(box(/may email me/)).not.toBeChecked();
    await expect(box(/may text me/)).not.toBeChecked();
    await box(/may email me/).check();
    await customer.getByRole("button", { name: "Create account" }).click();
    await expect(customer.getByRole("heading", { name: "Hello, Olive Example" })).toBeVisible();
    await expect(box(/may email me/)).toBeChecked();
    await expect(box(/may text me/)).not.toBeChecked();
  });

  await test.step("orders, and says yes to texts as well", async () => {
    await customer.goto("/order/altrincham/biryanism");
    await customer.getByRole("button", { name: "Add Chicken Dum Biryani" }).click(); // £10.95
    await customer.getByRole("dialog").getByRole("button", { name: /^Add 1/ }).click();
    await customer.getByRole("link", { name: /View basket/ }).click();
    await customer.getByRole("link", { name: "Go to checkout" }).click();
    await field(customer, "Phone number").fill("07700 900123");
    const times = customer.getByLabel(/^Collect from/).filter({ visible: true });
    await times.selectOption((await times.locator("option").last().getAttribute("value")) ?? "");
    await customer.getByRole("button", { name: /^Place order/ }).click();
    await expect(customer.getByRole("heading", { name: "Order placed" })).toBeVisible();
    reference = (await text(customer, /^[0-9A-F]{6}$/).textContent()) ?? "";
    await customer.goto("/account");
    await box(/may text me/).check();
    await customer.getByRole("button", { name: "Save my choice" }).click();
    await expect(text(customer, "Your choice is saved.")).toBeVisible();
  });

  await test.step("an admin finds the customer, without the name in the address", async () => {
    await admin.goto("/staff/sign-in");
    await signIn(admin, "admin@tessma.example.test", password("BROWSER_TEST_ADMIN_PASSWORD"));
    await admin.getByRole("link", { name: "Customers", exact: true }).click();
    await admin.getByRole("link", { name: "Email offers", exact: true }).click();
    await expect(text(admin, "Said yes to offers by email.")).toBeVisible();
    await field(admin, "Name, email or phone").fill("nobody like this");
    await admin.getByRole("button", { name: "Search" }).click();
    await expect(text(admin, "Nobody found")).toBeVisible();
    await field(admin, "Name, email or phone").fill("olive");
    await admin.getByRole("button", { name: "Search" }).click();
    await expect(admin.getByRole("row").filter({ hasText: "Olive Example", visible: true })).toContainText("£10.95");
    expect(admin.url()).not.toContain("olive");
    await admin.getByRole("link", { name: "Olive Example" }).click();
    await expect(admin.getByRole("heading", { name: "Olive Example" })).toBeVisible();
    await expect(admin.getByRole("link", { name: reference }).filter({ visible: true })).toBeVisible();
    await expect(text(admin, "Said yes to email offers when signing up")).toBeVisible();
  });

  await test.step("an admin switches the welcome message on; it is prepared once, and not sent", async () => {
    const back = admin.url();
    await admin.goto("/staff/marketing?view=welcome");
    await expect(text(admin, "Test mode: nothing is sent")).toBeVisible();
    await field(admin, "Text").fill("Hi {name}, use {code}");
    await admin.getByRole("checkbox", { name: /is on/ }).check();
    await admin.getByRole("button", { name: "Save message" }).click();
    await expect(text(admin, "Choose the discount code that {code} stands for.")).toBeVisible();
    await expect(field(admin, "Text")).toHaveValue("Hi {name}, use {code}");
    await field(admin, "Text").fill("Hi {name}, browser test welcome.");
    await admin.getByRole("button", { name: "Save message" }).click();
    await expect(text(admin, "Message saved.")).toBeVisible();
    await admin.getByRole("link", { name: /^Prepared/ }).click();
    await admin.getByRole("button", { name: "Prepare now" }).click();
    await expect(text(admin, "1 message prepared. Nothing was sent.")).toBeVisible();
    await expect(text(admin, /browser test welcome\.[\s\S]*You can stop them at any time/)).toBeVisible();
    await admin.getByRole("button", { name: "Prepare now" }).click();
    await expect(text(admin, "Nothing new to prepare.")).toBeVisible();
    await admin.goto(back);
  });

  await test.step("an admin writes an offer with a code for the evening, and sends it to everyone who said yes", async () => {
    const back = admin.url();
    await admin.goto("/staff/discounts/new");
    await field(admin, "Code").fill("EVENING15");
    await field(admin, "Percent off").fill("15");
    await field(admin, "First day").fill("2026-01-01");
    await field(admin, "From").fill("17:00");
    await field(admin, "Until").fill("21:00");
    await admin.getByRole("button", { name: "Create code" }).click();
    await expect(text(admin, "Only 17:00 to 21:00")).toBeVisible();
    await admin.goto("/staff/marketing");
    await admin.getByRole("link", { name: "Write an offer" }).click();
    await field(admin, "Subject of the email").fill("Browser test offer");
    await field(admin, "Text").fill("Hi {name}, use {code} tonight.");
    await admin.getByRole("combobox", { name: /Discount code/ }).selectOption({ label: "EVENING15: 15% off" });
    await admin.getByRole("button", { name: "Save and check it" }).click();
    await expect(text(admin, /Code EVENING15: 15% off your order\. Order between 17:00 and 21:00\./)).toBeVisible();
    await expect(text(admin, /1 customer: 1 by email, 0 by text/)).toBeVisible();
    await admin.getByRole("button", { name: "Send now…" }).click();
    await admin.getByRole("button", { name: "Yes, send it" }).click();
    await expect(text(admin, /^Prepared for 1 customer/)).toBeVisible();
    await admin.goto(back);
  });

  await test.step("the admin stops the emails; the customer sees it, and the log keeps it", async () => {
    await admin.getByRole("button", { name: "Stop email offers…" }).click();
    await admin.getByRole("button", { name: "Yes, stop them" }).click();
    await expect(text(admin, "Email offers stopped.")).toBeVisible();
    await expect(text(admin, /stopped email offers for them$/)).toBeVisible();
    await expect(admin.getByRole("button", { name: "Stop email offers…" })).toHaveCount(0);
    await expect(admin.getByRole("button", { name: "Stop text offers…" })).toBeVisible();
    await customer.goto("/account");
    await expect(box(/may email me/)).not.toBeChecked();
    await expect(box(/may text me/)).toBeChecked();
    await admin.goto("/staff/activity?area=customers");
    await expect(text(admin, /Stopped sending offers to/)).toBeVisible();
  });

  expect(customerProblems).toEqual([]);
  expect(adminProblems).toEqual([]);
});

test("an admin quotes for catering, and the customer declines one and accepts the next", async ({ browser }) => {
  const { page: customer, problems: customerProblems } = await openWindow(browser);
  const { page: admin, problems: adminProblems } = await openWindow(browser);
  const open = async () => customer.goto((await admin.getByRole("link", { name: "See what the customer sees" }).filter({ visible: true }).getAttribute("href")) ?? "");

  await test.step("the customer asks", async () => {
    await customer.goto("/catering");
    await field(customer, "Kind of event").selectOption({ label: "Office lunch" });
    await field(customer, "Date").fill(`${new Date().getFullYear() + 1}-09-01`);
    await field(customer, "Number of guests").fill("40");
    await field(customer, "Where is it?").fill("Example House, Testville");
    await field(customer, "Name").fill("Casey Example");
    await field(customer, "Phone number").fill("07700 900123");
    await field(customer, "Email").fill("casey@example.com");
    await customer.getByRole("button", { name: "Send enquiry" }).click();
    await expect(customer.getByRole("heading", { name: /we’ve got your enquiry/ })).toBeVisible();
  });
  const reference = (await text(customer, /^[0-9A-F]{6}$/).textContent()) ?? "";

  const waiting = () => admin.getByRole("region", { name: /^Needs attention/ }).getByRole("listitem").filter({ hasText: `Catering ${reference}` });

  await test.step("the admin sees it on the front page, and adds an extra to the prices", async () => {
    await admin.goto("/staff/sign-in");
    await signIn(admin, "admin@tessma.example.test", password("BROWSER_TEST_ADMIN_PASSWORD"));
    await expect(waiting()).toContainText("New enquiry");
    await expect(waiting()).toContainText("Office lunch for 40");
    await admin.getByRole("link", { name: "Catering", exact: true }).click();
    await admin.getByRole("link", { name: "Packages and prices" }).click();
    await admin.getByRole("link", { name: "Add a package or extra" }).click();
    await field(admin, "What is it?").selectOption({ label: "Extra, one price" });
    await field(admin, "Name").fill("Soft drinks");
    await field(admin, "Price in pounds").fill("45");
    await admin.getByRole("button", { name: "Add it" }).click();
    await expect(text(admin, "There is already something with this name.")).toBeVisible();
    await field(admin, "Name").fill("Serving dishes");
    await admin.getByRole("button", { name: "Add it" }).click();
    await expect(admin.getByRole("link", { name: "Serving dishes" })).toBeVisible();
  });

  await test.step("makes a quote; the price follows every change", async () => {
    await admin.getByRole("link", { name: "Catering", exact: true }).click();
    await expect(admin.getByRole("heading", { name: "Catering enquiries" })).toBeVisible(); // the Overview links to the enquiry too
    await admin.getByRole("link", { name: reference }).click();
    await field(admin, "Package").selectOption({ label: "Street food mix, £13.50 per guest" });
    await expect(text(admin, "£540.00").first()).toBeVisible();
    await field(admin, "Guests").fill("10");
    await expect(text(admin, "Street food mix is for 20 guests or more.")).toBeVisible();
    await expect(admin.getByRole("button", { name: "Make quote 1" })).toBeDisabled();
    await field(admin, "Guests").fill("40");
    await admin.getByLabel("Soft drinks, £1.75 per guest").check();
    await admin.getByLabel("Serving dishes, £45.00").check();
    await expect(text(admin, "£655.00")).toBeVisible(); // 540 + 70 + 45
    await field(admin, "Message to the customer (optional)").fill("We can be there from 11.");
    await admin.getByRole("button", { name: "Make quote 1" }).click();
    await expect(text(admin, "The quote is ready. Copy its link and send it to the customer.")).toBeVisible();
    await expect(text(admin, "Waiting for an answer")).toBeVisible();
  });

  await test.step("the customer reads it without signing in, and declines", async () => {
    await open();
    await expect(customer.getByRole("heading", { name: "Your catering quote" })).toBeVisible();
    await expect(text(customer, "We can be there from 11.")).toBeVisible();
    await expect(text(customer, "£655.00")).toBeVisible();
    await expect(text(customer, "£196.50")).toBeVisible(); // 30% deposit
    await expect(text(customer, "Casey Example")).toHaveCount(0);
    await customer.getByRole("button", { name: "Decline…" }).click();
    await customer.getByRole("button", { name: "Yes, decline" }).click();
    await expect(customer.getByRole("heading", { name: "You declined this quote" })).toBeVisible();
  });
  const oldLink = customer.url();

  await test.step("the admin makes a cheaper one, and the old link shows no price", async () => {
    await admin.reload();
    await expect(text(admin, "Declined").first()).toBeVisible();
    await admin.getByRole("button", { name: "Make a new version…" }).click();
    await expect(admin.getByLabel("Soft drinks, £1.75 per guest")).toBeChecked(); // starts as the last one
    await admin.getByLabel("Serving dishes, £45.00").uncheck();
    await expect(text(admin, "£610.00")).toBeVisible();
    await admin.getByRole("button", { name: "Make quote 2" }).click();
    await expect(text(admin, "Earlier: quote 1 (£655.00)")).toBeVisible();
    await customer.goto(oldLink);
    await expect(customer.getByRole("heading", { name: "There is a newer quote" })).toBeVisible();
    await expect(text(customer, /£/)).toHaveCount(0);
  });

  await test.step("the customer accepts, and the enquiry goes ahead", async () => {
    await open();
    await customer.getByRole("button", { name: "Accept this quote…" }).click();
    await expect(customer.getByRole("heading", { name: "Accept the quote of £610.00?" })).toBeVisible();
    await customer.getByRole("button", { name: "Yes, accept" }).click();
    await expect(customer.getByRole("heading", { name: "You accepted this quote" })).toBeVisible();
    await expect(customer.getByRole("button", { name: /Accept|Decline/ })).toHaveCount(0);
    await admin.reload();
    await expect(text(admin, "Accepted quote 2: £610.00.")).toBeVisible();
    await expect(admin.getByRole("button", { name: "Make a new version…" })).toHaveCount(0);
    await admin.getByRole("link", { name: "Catering enquiries" }).click();
    await admin.getByRole("link", { name: "Finished", exact: true }).click();
    await expect(admin.getByRole("row").filter({ hasText: reference, visible: true })).toContainText("Accepted");
  });

  await test.step("the front page points out the answer until somebody follows it up", async () => {
    await admin.getByRole("link", { name: "Overview", exact: true }).click();
    await expect(waiting()).toContainText("Quote accepted");
    await waiting().getByRole("link").click();
    await field(admin, "Note").fill("Phoned to say thank you.");
    await admin.getByRole("button", { name: "Save update" }).click();
    await expect(text(admin, "Phoned to say thank you.")).toBeVisible();
    await admin.getByRole("link", { name: "Overview", exact: true }).click();
    await expect(admin.getByRole("region", { name: /^Needs attention/ })).toBeVisible();
    await expect(waiting()).toHaveCount(0);
  });

  await test.step("a wrong link finds nothing", async () => {
    await customer.goto(`/catering/quote/${"x".repeat(43)}`);
    await expect(customer.getByRole("heading", { name: "We couldn’t find that quote" })).toBeVisible();
  });

  expect([...customerProblems, ...adminProblems]).toEqual([]);
});

test("a waiter looks after a table: two orders, food before payment, one bill at the end", async ({ browser }) => {
  const { page: admin, problems: adminProblems } = await openWindow(browser);
  const { page: waiter, problems: waiterProblems } = await openWindow(browser);
  const button = (name: string | RegExp) => waiter.getByRole("button", { name }).filter({ visible: true });
  const ticket = (reference: string) => waiter.getByRole("article", { name: `Order ${reference}` });
  const table = waiter.getByRole("link", { name: /^Table Window/ });
  const sent = async () => (await text(waiter, /^Sent to the kitchen: /).innerText()).match(/[0-9A-F]{6}/)![0];

  await test.step("an admin adds a table", async () => {
    await admin.goto("/staff/locations");
    await signIn(admin, "admin@tessma.example.test", password("BROWSER_TEST_ADMIN_PASSWORD"));
    await admin.getByRole("link", { name: "Locations", exact: true }).click();
    await admin.getByRole("link", { name: /Altrincham/ }).filter({ visible: true }).click();
    await field(admin, "New table").fill("Window");
    await field(admin, "Seats").fill("none");
    await admin.getByRole("button", { name: "Add table" }).click();
    await expect(text(admin, "Enter the number of seats.")).toBeVisible();
    await field(admin, "Seats").fill("3");
    await admin.getByRole("button", { name: "Add table" }).click();
    await expect(field(admin, "Name of table Window")).toHaveValue("Window");
  });

  await test.step("on a phone, the waiter sends the first dishes for a free table", async () => {
    await waiter.setViewportSize({ width: 390, height: 844 });
    await waiter.goto("/staff/tables");
    await signIn(waiter, "kitchen@tessma.example.test", password("BROWSER_TEST_KITCHEN_PASSWORD"));
    await waiter.getByRole("link", { name: "Tables", exact: true }).click();
    await expect(table).toContainText("Free · 3 seats");
    await table.click();
    await button("BIRYANISM").click();
    await button(/^Cucumber Raita/).click();
    await waiter.getByRole("link", { name: "Check and send · 1 · £2.50" }).click();
    await waiter.getByLabel("Someone has a food allergy").filter({ visible: true }).check();
    await field(waiter, "What are they allergic to?").fill("peanuts");
    await button("Send to the kitchen").click();
    await expect(waiter.getByRole("heading", { name: "Ordered so far" })).toBeVisible();
  });
  const first = await sent();

  await test.step("the kitchen reads the allergy and cooks; the waiter serves", async () => {
    await waiter.getByRole("link", { name: "Kitchen", exact: true }).click();
    await expect(ticket(first)).toContainText("Table Window");
    await expect(ticket(first)).toContainText("peanuts");
    await ticket(first).getByRole("button", { name: /^Accept/ }).click();
    await ticket(first).getByRole("button", { name: /^Allergy read, accept/ }).click();
    await ticket(first).getByRole("button", { name: /^Ready/ }).click();
    await expect(ticket(first).getByRole("button", { name: /^Served/ })).toBeVisible(); // saved
    await waiter.getByRole("link", { name: "Tables", exact: true }).click();
    await expect(table).toContainText("Ready to serve");
    await table.click();
    await button(`Served ${first}`).click();
    await expect(text(waiter, "Served").first()).toBeVisible();
  });

  await test.step("more dishes go on the same bill, with the allergy filled in", async () => {
    await button("Add dishes").click();
    await expect(field(waiter, "What are they allergic to?")).toHaveValue("peanuts");
    await button("BIRYANISM").click();
    await button(/^Cucumber Raita/).click();
    await button("Send to the kitchen").click();
    await expect(button("Paid £5.00")).toBeVisible();
    await expect(text(waiter, "One order hasn’t been served yet.")).toBeVisible();
  });

  await test.step("the guests pay once and the table is free", async () => {
    await button("£10.00").click();
    await expect(text(waiter, "Change: £5.00")).toBeVisible();
    await button("Paid £5.00").click();
    await expect(waiter.getByRole("heading", { name: "Table Window is free" })).toBeVisible();
    await waiter.getByRole("link", { name: "All tables" }).filter({ visible: true }).last().click();
    await expect(table).toContainText("Free · 3 seats");
    await table.click();
    await expect(button("BIRYANISM")).toBeVisible(); // ready for the next guests, not still saying "is free"
  });
  expect([...adminProblems, ...waiterProblems]).toEqual([]);
});
