import type { Metadata } from "next";

import { AuthShell } from "@/components/auth/auth-shell";

import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Log in · auto-bewertung",
};

export default function LoginPage() {
  return (
    <AuthShell
      heading="Welcome back."
      intro="Your review inbox is one step away. After you log in you can:"
      points={[
        {
          icon: "inbox",
          text: "See new reviews from every location in one inbox",
        },
        {
          icon: "sparkle",
          text: "Read, edit and approve the AI's draft replies",
        },
        { icon: "check", text: "Publish your replies back to Google" },
      ]}
    >
      <LoginForm />
    </AuthShell>
  );
}
