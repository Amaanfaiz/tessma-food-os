import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GROUPS, isCurrent, ROW_LINKS } from "@/lib/staff-nav";
import { MenuNav, RowNav, SideNav } from "./StaffNav";

const { path } = vi.hoisted(() => ({ path: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: path }));

const current = () => screen.getAllByRole("link", { hidden: true }).filter((a) => a.getAttribute("aria-current") === "page").map((a) => a.textContent);
const button = () => screen.getByRole("button");

describe("staff navigation", () => {
  beforeEach(() => void path.mockReturnValue("/staff/orders/123"));

  it("marks the section you are in, also on a page inside it", () => {
    expect(isCurrent("/staff", "/staff/orders")).toBe(false);
    expect(isCurrent("/staff/kitchen", "/staff/kitchen-board")).toBe(false);
    render(<SideNav groups={GROUPS.admin} />);
    expect(current()).toEqual(["Orders"]);
  });

  it("every page has one place; kitchen staff and drivers get none of the admin pages", () => {
    const admin = GROUPS.admin.flatMap((g) => g.links.map((l) => l.href));
    expect(new Set(admin).size).toBe(admin.length);
    render(<RowNav links={ROW_LINKS.kitchen} />);
    expect(screen.getAllByRole("link").map((a) => a.textContent)).toEqual(["Overview", "Orders", "Kitchen", "Till", "Tables", "Brands", "Locations"]);
    expect(ROW_LINKS.driver.map((l) => l.label)).toEqual(["Deliveries"]);
    expect(ROW_LINKS.brand_manager.map((l) => l.label)).toEqual(["Sold out", "Sales"]);
  });

  it("a manager gets the pages of a kitchen, and none about the whole business", () => {
    const pages = GROUPS.manager.flatMap((g) => g.links.map((l) => l.href));
    expect(pages).toEqual(["/staff", "/staff/orders", "/staff/kitchen", "/staff/till", "/staff/tables", "/staff/dishes", "/staff/locations", "/staff/brands", "/staff/team", "/staff/sales", "/staff/feedback"]);
  });

  it("the menu opens and closes with its button, a choice, Escape or a press beside it", async () => {
    render(<MenuNav groups={GROUPS.admin} />);
    const isOpen = () => screen.queryByRole("navigation", { name: "Staff" }) !== null;
    expect([isOpen(), button().getAttribute("aria-expanded")]).toEqual([false, "false"]);
    await userEvent.click(button());
    expect([isOpen(), button().textContent]).toEqual([true, "Close menu"]);
    expect(within(screen.getByRole("list", { name: "Business" })).getAllByRole("link").map((a) => a.textContent)).toEqual(["Sales", "Team", "Activity"]);
    await userEvent.keyboard("{Escape}");
    expect([isOpen(), document.activeElement === button()]).toEqual([false, true]);
    await userEvent.click(button());
    await userEvent.click(document.body);
    expect(isOpen()).toBe(false);
    await userEvent.click(button());
    screen.getByRole("link", { name: "Sales" }).addEventListener("click", (event) => event.preventDefault()); // jsdom can't follow links
    await userEvent.click(screen.getByRole("link", { name: "Sales" }));
    expect(isOpen()).toBe(false);
  });
});
