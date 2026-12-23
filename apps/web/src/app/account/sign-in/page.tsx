import Link from "next/link";
import { Suspense } from "react";
import { CustomerSignInForm } from "@/components/storefront/AccountForms";
import { Card } from "@/components/ui/Card";
import { LoadingState } from "@/components/ui/states";
import { afterSignIn, CUSTOMER_SIGN_UP_PATH, withNext } from "@/lib/customer";

export const metadata = { title: "Sign in" };

export default function SignInPage({ searchParams }: PageProps<"/account/sign-in">) {
  return (
    <div className="mx-auto flex max-w-md flex-col gap-6">
      <header>
        <h1 className="text-3xl font-bold text-ink">Sign in</h1>
        <p className="mt-2 text-pretty text-ink-muted">See your orders and check out faster.</p>
      </header>
      <Suspense fallback={<LoadingState label="Loading…" rows={3} />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Form({ searchParams }: Pick<PageProps<"/account/sign-in">, "searchParams">) {
  const next = afterSignIn((await searchParams).next);
  return (
    <>
      <Card className="p-6">
        <CustomerSignInForm next={next} />
      </Card>
      <p className="text-ink">
        New here?{" "}
        <Link href={withNext(CUSTOMER_SIGN_UP_PATH, next)} className="inline-flex min-h-11 items-center font-semibold text-primary-700 underline">
          Create an account
        </Link>
      </p>
    </>
  );
}
