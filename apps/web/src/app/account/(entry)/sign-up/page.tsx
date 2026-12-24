import Link from "next/link";
import { Suspense } from "react";
import { AccountEntry } from "@/components/storefront/AccountEntry";
import { SignUpForm } from "@/components/storefront/AccountForms";
import { LoadingState } from "@/components/ui/states";
import { afterSignIn, CUSTOMER_SIGN_IN_PATH, guestPath, withNext } from "@/lib/customer";
import { getOfferWording } from "@/lib/customer-session";

export const metadata = { title: "Create your account" };

export default function SignUpPage({ searchParams }: PageProps<"/account/sign-up">) {
  return (
    <AccountEntry page="sign-up" title="Good food remembers you">
      <header>
        <h1 className="text-3xl font-bold text-ink">Create your account</h1>
        <p className="mt-1 text-pretty text-ink-muted">It takes a minute. You can also order without an account.</p>
      </header>
      <Suspense fallback={<LoadingState label="Loading…" rows={3} />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </AccountEntry>
  );
}

async function Form({ searchParams }: Pick<PageProps<"/account/sign-up">, "searchParams">) {
  const next = afterSignIn((await searchParams).next);
  const wording = await getOfferWording();
  return (
    <>
      <SignUpForm next={next} wording={wording} />
      <div className="flex flex-col items-center border-t border-border pt-3 text-center">
        <p className="text-ink">
          Already have an account?{" "}
          <Link href={withNext(CUSTOMER_SIGN_IN_PATH, next)} className="inline-flex min-h-11 items-center font-semibold text-primary-700 underline">
            Sign in
          </Link>
        </p>
        <Link href={guestPath(next)} className="inline-flex min-h-11 items-center font-semibold text-primary-700 hover:underline">
          Carry on as a guest
        </Link>
      </div>
    </>
  );
}
