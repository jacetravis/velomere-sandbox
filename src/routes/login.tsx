import { useEffect, useState } from "react";
import { createFileRoute, Navigate } from "@tanstack/react-router";
import { SignInScreen } from "@/components/sign-in-screen";
import { OpeningHold, StartupEmblem } from "@/components/startup-hold";
import { SANDBOX_ANONYMOUS } from "@/lib/auth/sandbox-guest";
import { useCurrentUserState } from "@/lib/auth/use-current-user";

export const Route = createFileRoute("/login")({ component: Login });

function Login() {
  const [mounted, setMounted] = useState(false);
  const { user, isPending } = useCurrentUserState();
  useEffect(() => setMounted(true), []);
  if (!mounted) return <StartupEmblem />;
  if (isPending) return <OpeningHold />;
  if (user) return <Navigate to="/" />;
  if (SANDBOX_ANONYMOUS) return <OpeningHold failed />;
  return <SignInScreen />;
}
