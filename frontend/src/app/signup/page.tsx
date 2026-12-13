import type { Metadata } from "next";

import { AuthShell } from "@/components/auth/auth-shell";

import { SignupForm } from "./signup-form";

export const metadata: Metadata = {
  title: "Create an account · auto-bewertung",
};

export default function SignupPage() {
  return (
    <AuthShell
      heading="Answer every review."
      intro="Create your account in a minute. Then you can:"
      points={[
        { icon: "pin", text: "Add your locations and connect them to Google" },
        { icon: "voice", text: "Set the tone your replies should have" },
        { icon: "sparkle", text: "Get a draft reply for every new review" },
      ]}
    >
      <SignupForm />
    </AuthShell>
  );
}
