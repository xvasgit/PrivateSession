"use client";
import { useState } from "react";
import { Button } from "../ui/button";

// Separate from the credential form: the header is on every page, and importing
// it from there would also send the form and its validation library everywhere.
export function SignOutButton() {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  return (
    <div>
      <Button
        disabled={pending}
        type="button"
        onClick={async () => {
          setPending(true);
          try {
            const response = await fetch("/api/auth/sign-out/", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: "{}",
            });
            if (!response.ok) throw new Error();
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Discard private client state at the authentication boundary.
            window.location.assign("/");
          } catch {
            setMessage("Could not sign out. Please retry.");
            setPending(false);
          }
        }}
      >
        {pending ? "Signing out…" : "Sign out"}
      </Button>
      {message && <span role="status">{message}</span>}
    </div>
  );
}
