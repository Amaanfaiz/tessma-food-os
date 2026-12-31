import type { StaffRole } from "./api";

/** Who runs a kitchen: admins all of them, managers their own (ADR 0043). The API checks it; this decides what is shown. */
export const runsKitchens = (role: StaffRole) => role === "admin" || role === "manager";

/** What a manager may give, for their own kitchens. Managers and admins are made by an admin. */
export const MANAGED_ROLES: StaffRole[] = ["kitchen", "driver", "brand_manager"];

/** In the order they are offered. */
export const STAFF_ROLES: Record<StaffRole, { label: string; tone: "info" | "neutral"; description: string }> = {
  kitchen: { label: "Kitchen", tone: "neutral", description: "Sees and moves along the orders of their own kitchens." },
  driver: { label: "Driver", tone: "neutral", description: "Takes deliveries from their own kitchens on their phone. Sees nothing else." },
  brand_manager: { label: "Brand sub-manager", tone: "info", description: "Looks after one brand in one kitchen: marks its dishes sold out and sees its sales. Sees nothing else." },
  manager: { label: "Manager", tone: "info", description: "Runs their own kitchens: hours, tables, sales, feedback and the staff there. Sees no other kitchen." },
  admin: { label: "Admin", tone: "info", description: "Sees every kitchen, and changes menus, locations and staff." },
};
