"use client";

import { useEffect, useId, useRef, useState } from "react";
import { STARTUP_WAIT_MS } from "@/lib/startup-recovery";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { Button } from "@/components/ui/button";

export function useBoundedWait(active: boolean, resetKey: number) {
  const [due, setDue] = useState(false);
  useEffect(() => {
    if (!active) {
      setDue(false);
      return;
    }
    setDue(false);
    const id = window.setTimeout(() => setDue(true), STARTUP_WAIT_MS);
    return () => window.clearTimeout(id);
  }, [active, resetKey]);
  return active && due;
}

export function StartupEmblem() {
  return (
    <div className="grid min-h-dvh place-items-center bg-bg">
      <div role="status" aria-live="polite" aria-busy="true">
        <img src="/emblem.jpg" alt="" className="size-12 rounded-full opacity-80" />
        <span className="sr-only">Opening the table.</span>
      </div>
    </div>
  );
}

export function StartupRecover({
  title,
  detail,
  onRetry,
}: {
  title: string;
  detail: string;
  onRetry: () => void;
}) {
  const titleId = useId();
  const detailId = useId();
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    button.current?.focus();
  }, []);
  return (
    <div className="grid min-h-dvh place-items-center bg-bg px-6 text-center text-fg" role="status" aria-live="polite">
      <div className="grid max-w-sm gap-3">
        <img src="/emblem.jpg" alt="" className="mx-auto size-12 rounded-full" />
        <h1 id={titleId} className="font-display text-2xl">{title}</h1>
        <p id={detailId} className="text-sm text-subtle">{detail}</p>
        <Button ref={button} type="button" onClick={onRetry} aria-describedby={detailId}>Retry</Button>
      </div>
    </div>
  );
}

/** Spinner, then one Retry, for a session or guest open that has not finished. */
export function OpeningHold({ failed = false }: { failed?: boolean }) {
  const { startupKind, startupPhase, retryStartup } = useCurrentUserState();
  const [sessionTry, setSessionTry] = useState(0);
  const sessionStalled = useBoundedWait(startupKind === "session", sessionTry);
  const claimed = useRef("");
  const guestStalled = startupKind === "guest" && startupPhase === "stalled";
  const offer = failed || guestStalled || sessionStalled;
  if (!offer) return <StartupEmblem />;
  const guestFailed = failed && startupKind === "guest";
  return (
    <StartupRecover
      title={guestFailed ? "This browser couldn’t open its own table." : "This table is still opening."}
      detail={guestFailed
        ? "Nothing from another browser was opened. Nothing was reset."
        : "Nothing was reset, and no other browser’s table was opened."}
      onRetry={() => {
        const key = `${startupKind}:${startupPhase}:${sessionTry}:${failed ? "failed" : "wait"}`;
        if (claimed.current === key) return;
        claimed.current = key;
        if (startupKind === "session") setSessionTry((current) => current + 1);
        if (!retryStartup()) claimed.current = "";
      }}
    />
  );
}
