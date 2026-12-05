import { createServerFn } from "@tanstack/react-start";
import { SANDBOX_ANONYMOUS, isGuestToken } from "@/lib/auth/sandbox-guest";

export const ensureSandboxGuest = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const token = (input as { token?: unknown } | null)?.token;
    return { token: typeof token === "string" && isGuestToken(token) ? token : null };
  })
  .handler(async ({ data }) => {
    if (!SANDBOX_ANONYMOUS) throw new Error("This copy does not open a guest table.");
    const { assertSameSiteRequest } = await import("./isolation.server");
    const { establishSandboxGuest } = await import("./sandbox-guest.server");
    assertSameSiteRequest();
    return establishSandboxGuest(data.token);
  });
