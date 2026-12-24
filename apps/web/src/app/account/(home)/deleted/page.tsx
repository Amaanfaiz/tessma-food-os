import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";

export const metadata = { title: "Account deleted" };

export default function DeletedPage() {
  return (
    <div className="flex max-w-xl flex-col items-start gap-4">
      <h1 className="text-3xl font-bold text-ink">Your account is deleted</h1>
      <p className="text-ink-muted">You can still order as a guest.</p>
      <Link href="/order" className={buttonClass({ variant: "secondary" })}>
        Choose a kitchen
      </Link>
    </div>
  );
}
