import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { columns } from "@/lib/sales";
import { SalesChart } from "./SalesChart";

const days = columns([
  { date: "2026-07-13", orders: 2, salesPence: 3000 },
  { date: "2026-07-14", orders: 0, salesPence: 0 },
  { date: "2026-07-15", orders: 1, salesPence: 895 },
]);

describe("SalesChart", () => {
  it("names the best day, and the arrow keys read every column", () => {
    render(<SalesChart columns={days} title="Sales per day" />);
    const chart = screen.getByRole("img", { name: /^Sales per day\. Highest: £30\.00, Monday 13 July/ });
    const status = screen.getByRole("status");
    expect(status.textContent).toBe("");
    fireEvent.focus(chart);
    expect(status.textContent).toContain("Wednesday 15 July: £8.95, 1 order");
    fireEvent.keyDown(chart, { key: "ArrowRight" }); // already at the end
    expect(status.textContent).toContain("Wednesday 15 July");
    fireEvent.keyDown(chart, { key: "ArrowLeft" });
    expect(status.textContent).toContain("Tuesday 14 July: £0.00, 0 orders");
    fireEvent.keyDown(chart, { key: "Home" });
    expect(status.textContent).toContain("Monday 13 July: £30.00, 2 orders");
    fireEvent.blur(chart);
    expect(status.textContent).toBe("");
  });

  it("has every number in the table too", () => {
    render(<SalesChart columns={days} title="Sales per day" />);
    const rows = within(screen.getByRole("table", { hidden: true })).getAllByRole("row", { hidden: true });
    expect(rows.map((r) => r.textContent)).toEqual(["DayOrdersSales", "Monday 13 July2£30.00", "Tuesday 14 July0£0.00", "Wednesday 15 July1£8.95"]);
  });
});
