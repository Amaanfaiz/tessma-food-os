import Link from "next/link";
import { Suspense } from "react";
import { AccountEntry } from "@/components/storefront/AccountEntry";
import { CustomerSignInForm } from "@/components/storefront/AccountForms";
import { LoadingState } from "@/components/ui/states";
import { afterSignIn, CUSTOMER_SIGN_UP_PATH, guestPath, withNext } from "@/lib/customer";

export const metadata = { title: "Sign in" };

export default function SignInPage({ searchParams }: PageProps<"/account/sign-in">) {
  return (
    <AccountEntry page="sign-in" title="One basket, every craving">
      <header>
        <h1 className="text-3xl font-bold text-ink">Welcome back</h1>
        <p className="mt-1 text-pretty text-ink-muted">Sign in to see your orders and check out faster.</p>
      </header>
      <Suspense fallback={<LoadingState label="Loading…" rows={3} />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </AccountEntry>
  );
}

async function Form({ searchParams }: Pick<PageProps<"/account/sign-in">, "searchParams">) {
  const next = afterSignIn((await searchParams).next);
  return (
    <>
      <CustomerSignInForm next={next} />
      <div className="flex flex-col items-center border-t border-border pt-3 text-center">
        <p className="text-ink">
          New here?{" "}
          <Link href={withNext(CUSTOMER_SIGN_UP_PATH, next)} className="inline-flex min-h-11 items-center font-semibold text-primary-700 underline">
            Create an account
          </Link>
        </p>
        <Link href={guestPath(next)} className="inline-flex min-h-11 items-center font-semibold text-primary-700 hover:underline">
          Carry on as a guest
        </Link>
      </div>
    </>
  );
}
