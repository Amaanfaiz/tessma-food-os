import type { StaffRole } from "./api";

/** In the order they are offered. */
export const STAFF_ROLES: Record<StaffRole, { label: string; tone: "info" | "neutral"; description: string }> = {
  kitchen: { label: "Kitchen", tone: "neutral", description: "Sees and moves along the orders of their own kitchens." },
  driver: { label: "Driver", tone: "neutral", description: "Takes deliveries from their own kitchens on their phone. Sees nothing else." },
  admin: { label: "Admin", tone: "info", description: "Sees every kitchen, and changes menus, locations and staff." },
};
