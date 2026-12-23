"use server";

import { apiRequest } from "@/lib/api";
import type { DriverBoard, DriverStep } from "@/lib/driver";
import { tokenOrSignIn } from "@/lib/staff-action";

export type DriverStepResult = { ok: true; board: DriverBoard } | { ok: false; message: string };

/** Drivers only: the API checks the role, and that the order is theirs (ADR 0020). */
export async function driverStepAction(orderId: string, change: DriverStep): Promise<DriverStepResult> {
  const token = await tokenOrSignIn();
  const path = { take: "take", delivered: "delivered", return: "return" }[change.step];
  if (!path) return { ok: false, message: "Unknown step." };
  const body = change.step === "return" ? { reason: change.reason } : undefined;
  const result = await apiRequest<DriverBoard>(`/v1/driver/orders/${encodeURIComponent(orderId)}/${path}`, { method: "POST", token, body });
  if (result.ok) return { ok: true, board: result.data };
  if (result.status === 401) return { ok: false, message: "You’ve been signed out. Sign in again." };
  return { ok: false, message: result.status === 0 ? "No connection. Try again: repeating a step is safe." : result.message };
}
