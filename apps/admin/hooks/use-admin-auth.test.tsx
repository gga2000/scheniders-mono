// @vitest-environment jsdom
// Round 15 (Tests new 7): the sign-in itself had no test, so reverting the
// refusal words to the auth server's own message, or dropping the security
// token, failed nothing.
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";

const supabase = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signInWithOAuth: vi.fn(),
  resetPasswordForEmail: vi.fn(),
}));
vi.mock("@supabase/ssr", () => ({
  createBrowserClient: () => ({
    auth: {
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
      signInWithPassword: supabase.signInWithPassword,
      signInWithOAuth: supabase.signInWithOAuth,
      resetPasswordForEmail: supabase.resetPasswordForEmail,
      signOut: async () => ({ error: null }),
    },
  }),
}));

import { AdminAuthProvider, useAdminAuth } from "./use-admin-auth";

type Auth = ReturnType<typeof useAdminAuth>;

function mount(): { current: Auth | null } {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon-key");
  const seen: { current: Auth | null } = { current: null };
  function Probe() {
    seen.current = useAdminAuth();
    return null;
  }
  render(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(AdminAuthProvider, null, createElement(Probe)),
    ),
  );
  return seen;
}

afterEach(() => {
  cleanup();
  supabase.signInWithPassword.mockReset();
  supabase.signInWithOAuth.mockReset();
  supabase.resetPasswordForEmail.mockReset();
  vi.unstubAllEnvs();
});

describe("signing in", () => {
  it("sends the security token, and gives a refusal in staff words", async () => {
    supabase.signInWithPassword.mockResolvedValue({
      error: new AuthApiError("Invalid login credentials", 400, "invalid_credentials"),
    });
    const auth = mount();
    let answer: { error: string | null; wrongPassword: boolean } | undefined;
    await act(async () => {
      answer = await auth.current?.signIn("staff@example.com", "secret", "token-1");
    });
    expect(supabase.signInWithPassword).toHaveBeenCalledWith({
      email: "staff@example.com",
      password: "secret",
      options: { captchaToken: "token-1" },
    });
    // The page adds where the password comes from, and a way to reset it.
    expect(answer).toEqual({ error: "Wrong email or password.", wrongPassword: true });
    expect(auth.current?.error).toBe("Wrong email or password.");
    expect(auth.current?.isLoading).toBe(false);
  });

  it("answers no error when the auth server takes the password", async () => {
    supabase.signInWithPassword.mockResolvedValue({ error: null });
    const auth = mount();
    let answer: { error: string | null; wrongPassword: boolean } | undefined;
    await act(async () => {
      answer = await auth.current?.signIn("staff@example.com", "secret");
    });
    expect(answer).toEqual({ error: null, wrongPassword: false });
    expect(auth.current?.error).toBeNull();
  });

  it("does not call a refused security check a wrong password", async () => {
    supabase.signInWithPassword.mockResolvedValue({
      error: new AuthApiError("captcha protection: request disallowed (timeout-or-duplicate)", 400, "captcha_failed"),
    });
    const auth = mount();
    let answer: { error: string | null; wrongPassword: boolean } | undefined;
    await act(async () => {
      answer = await auth.current?.signIn("staff@example.com", "secret", "token-1");
    });
    expect(answer).toEqual({ error: "The security check ran out before Sign in. Try again.", wrongPassword: false });
  });
});

/** 3 Dec 2026: the console had no way in but the exact password. */
describe("signing in with Google", () => {
  it("leaves for Google, which sends the browser back to the console's return route with the page asked for", async () => {
    supabase.signInWithOAuth.mockResolvedValue({ data: { provider: "google", url: "https://db.test/authorize" }, error: null });
    const auth = mount();
    let answer: { error: string | null } | undefined;
    await act(async () => {
      answer = await auth.current?.signInWithGoogle("/merchants?status=trial");
    });
    expect(supabase.signInWithOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=%2Fmerchants%3Fstatus%3Dtrial` },
    });
    expect(answer).toEqual({ error: null });
  });

  it("says so when it could not leave", async () => {
    supabase.signInWithOAuth.mockResolvedValue({ data: { provider: "google", url: null }, error: new AuthRetryableFetchError("Failed to fetch", 0) });
    const auth = mount();
    let answer: { error: string | null } | undefined;
    await act(async () => {
      answer = await auth.current?.signInWithGoogle("/");
    });
    expect(answer).toEqual({ error: "Could not reach the sign-in server. Check the connection, then try again." });
  });
});

describe("asking for a password reset link", () => {
  it("sends the email with the security token", async () => {
    supabase.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
    const auth = mount();
    let answer: { error: string | null } | undefined;
    await act(async () => {
      answer = await auth.current?.sendPasswordReset("staff@example.com", "token-1");
    });
    expect(supabase.resetPasswordForEmail).toHaveBeenCalledWith("staff@example.com", { captchaToken: "token-1" });
    expect(answer).toEqual({ error: null });
  });

  it("says to wait when a link was just sent", async () => {
    supabase.resetPasswordForEmail.mockResolvedValue({
      data: null,
      error: new AuthApiError("For security purposes, you can only request this after 37 seconds.", 429, "over_email_send_rate_limit"),
    });
    const auth = mount();
    let answer: { error: string | null } | undefined;
    await act(async () => {
      answer = await auth.current?.sendPasswordReset("staff@example.com", "token-1");
    });
    expect(answer).toEqual({ error: "A reset link was sent a moment ago. Wait a minute, then ask again." });
  });
});
