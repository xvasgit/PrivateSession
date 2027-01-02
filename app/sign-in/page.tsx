import { Suspense } from "react";
import { CredentialForm } from "@/components/auth/credential-form";
import { PageHeading } from "@/components/ui/page-heading";

type Props = { searchParams: Promise<{ password?: string }> };

export default function SignInPage({ searchParams }: Props) {
  return (
    <>
      <PageHeading
        eyebrow="Private access"
        title="Sign in"
        description="Open your private meeting library with your account."
      />
      <p className="my-5 max-w-2xl text-sm leading-6 text-slate-600">
        Accounts are created by an administrator. Only you can access your
        meetings through this app. Sessions last up to eight hours and survive
        server restarts. Signing out does not delete meetings. Use synthetic
        data in this lab.
      </p>
      {/* Only this notice depends on the URL; the form is prerendered. */}
      <Suspense>
        <PasswordChangedNotice searchParams={searchParams} />
      </Suspense>
      <CredentialForm />
    </>
  );
}

async function PasswordChangedNotice({ searchParams }: Props) {
  if ((await searchParams).password !== "changed") return null;
  return (
    <p role="status">Password changed. Sign in again with your new password.</p>
  );
}
