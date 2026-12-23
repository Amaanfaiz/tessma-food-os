/** Between a customer and the driver who has their order (ADR 0025), as the API returns them. */
export type Message = { id: string; from: "customer" | "driver"; text: string; at: string };
export type StaffMessage = Message & { driverName: string };
/** `key` stays the same when the same message is sent again, so it arrives once. */
export type NewMessage = { text: string; key: string };

export const DRIVER_REPLIES = ["I’m on my way.", "I’m outside.", "I can’t find the address.", "I’m running a few minutes late."];
export const CUSTOMER_REPLIES = ["I’m coming to the door.", "Please wait, I’ll be two minutes.", "Please call me."];
