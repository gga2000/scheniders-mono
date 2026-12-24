// @vitest-environment jsdom
// The login page after the console ended a sign-in (staff console audit,
// round 13). It says why staff are there, and does not send a sign-in it was
// sent away for back into the console, where it would be sent here again.
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

const push = vi.fn();
type SignIn = (email: string, password: string, captchaToken?: string) => Promise<{ error: string | null; wrongPassword: boolean }>;
type Answer = Promise<{ error: string | null }>;
const auth = vi.hoisted(() => ({
  user: null as { id: string } | null,
  signIn: vi.fn<SignIn>(async () => ({ error: null, wrongPassword: false })),
  signInWithGoogle: vi.fn<(nextPage: string) => Answer>(async () => ({ error: null })),
  sendPasswordReset: vi.fn<(email: string, captchaToken?: string) => Answer>(async () => ({ error: null })),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));
/** Whether the browser's sign-in is within the age limit: a new one, not the one the console ended. */
const live = vi.hoisted(() => ({ signIn: false }));
vi.mock("@/lib/admin-fetch", () => ({ holdsLiveSignIn: async () => live.signIn }));
// Like the real hook, a sign-in shows the hook as loading while it runs. The
// page keeps its card meanwhile (it used to blink away to a bare spinner).
vi.mock("@/hooks/use-admin-auth", async () => {
  const { useState } = await import("react");
  return {
    useAdminAuth: () => {
      const [isLoading, setIsLoading] = useState(false);
      const signIn: SignIn = async (...attempt) => {
        setIsLoading(true);
        const answer = await auth.signIn(...attempt);
        setIsLoading(false);
        return answer;
      };
      return {
        user: auth.user,
        signIn,
        signInWithGoogle: auth.signInWithGoogle,
        sendPasswordReset: auth.sendPasswordReset,
        isLoading,
      };
    },
  };
});
/** The props of the security check box, and how many times it was mounted. */
const captcha = vi.hoisted(() => ({
  mounts: 0,
  props: null as { onToken: (token: string | null) => void; onFailure?: () => void } | null,
}));
vi.mock("@scheniders/ui/turnstile", async () => {
  const { forwardRef, useEffect, useImperativeHandle } = await import("react");
  type Props = { onToken: (token: string | null) => void; onFailure?: () => void };
  return {
    // Like the real box, reset() drops the token it gave.
    TurnstileBox: forwardRef<{ reset: () => void }, Props>(function TurnstileBox(props, ref) {
      captcha.props = props;
      useImperativeHandle(ref, () => ({ reset: () => props.onToken(null) }));
      useEffect(() => {
        captcha.mounts += 1;
      }, []);
      return null;
    }),
  };
});

import LoginPage from "./page";

function open(address: string, user: { id: string } | null) {
  window.history.replaceState(null, "", address);
  auth.user = user;
  return render(createElement(LoginPage));
}

afterEach(() => {
  cleanup();
  live.signIn = false;
  push.mockClear();
  auth.signIn.mockReset();
  auth.signInWithGoogle.mockReset();
  auth.sendPasswordReset.mockReset();
  captcha.mounts = 0;
  vi.unstubAllEnvs();
});

describe("the login page", () => {
  it("says the sign-in ended, and does not send it back to the console", () => {
    open("/login?error=expired", { id: "u1" });
    expect(screen.getByRole("alert").textContent).toBe("Your sign-in ended after 16 hours. Sign in again.");
    expect(push).not.toHaveBeenCalled();
    // Round 14: the alert names its red for each theme itself; the page ink's dark red once sat on white at 1.76:1.
    expect(screen.getByRole("alert").className).not.toMatch(/var\(--/);
  });

  // Round 16 (Reliability new 5): with two tabs sent here, staff signed in on
  // one, and the other kept saying the sign-in ended, inviting a second one.
  it("goes on to the page asked for once a new sign-in is here, from this tab or another", async () => {
    live.signIn = true;
    open("/login?error=expired&next=%2Fmerchants", { id: "u1" });
    await act(async () => {});
    expect(push).toHaveBeenCalledWith("/merchants");
  });

  it("keeps the ended sign-in here, if ending it failed", async () => {
    live.signIn = false;
    open("/login?error=expired&next=%2Fmerchants", { id: "u1" });
    await act(async () => {});
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe("Your sign-in ended after 16 hours. Sign in again.");
  });

  it("says when a login has no access to the console", () => {
    open("/login?error=forbidden", null);
    expect(screen.getByRole("alert").textContent).toBe("This login has no access to the staff console.");
  });

  it("sends someone already signed in on to the console, and says nothing", () => {
    open("/login", { id: "u1" });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(push).toHaveBeenCalledWith("/");
  });

  // Round 14 (Workflow new 6): staff landed on Home, not on the page they had opened.
  it("sends someone already signed in on to the page they asked for", () => {
    open("/login?next=%2Fleads%2F7f1c%3Ftab%3Dnotes", { id: "u1" });
    expect(push).toHaveBeenCalledWith("/leads/7f1c?tab=notes");
  });

  it("never follows a page asked for on another site", () => {
    open("/login?next=%2F%2Fexample.com", { id: "u1" });
    expect(push).toHaveBeenCalledWith("/");
  });

  // Round 16 (Security new 1): the push went to "//example.com".
  it("never follows a dot segment to another site", () => {
    open("/login?next=%2F..%2F%2Fexample.com", { id: "u1" });
    expect(push).toHaveBeenCalledWith("/");
  });

  it("ignores a reason it does not know", () => {
    open("/login?error=constructor", null);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  // Round 14 (Workflow new 3): a failed security check left Sign in grey
  // with no word.
  it("says when the security check fails, and runs it again on Try again", () => {
    open("/login", null);
    expect(captcha.mounts).toBe(1);
    act(() => captcha.props?.onFailure?.());
    expect(screen.getByRole("alert").textContent).toContain("The security check did not finish, so Sign in is off.");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(captcha.mounts).toBe(2);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("drops the security check line once a check passes", () => {
    open("/login", null);
    act(() => captcha.props?.onFailure?.());
    act(() => captcha.props?.onToken("token"));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

/**
 * Round 15 (Tests new 7): the tests ran with no site key, so the security
 * check never held Sign in, and no test sent the form.
 */
describe("the login page with the security check on", () => {
  async function openWithCheck(address = "/login") {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "site-key");
    const { default: Page } = await import("./page");
    window.history.replaceState(null, "", address);
    auth.user = null;
    render(createElement(Page));
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "staff@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret" } });
  }
  const signInButton = () => screen.getByRole("button", { name: "Sign in" });
  async function press() {
    await act(async () => {
      fireEvent.click(signInButton());
    });
  }

  it("keeps Sign in off until the check passes, and while it has failed", async () => {
    await openWithCheck();
    expect(signInButton()).toHaveProperty("disabled", true);
    act(() => captcha.props?.onToken("token-1"));
    expect(signInButton()).toHaveProperty("disabled", false);
    act(() => captcha.props?.onToken(null));
    act(() => captcha.props?.onFailure?.());
    expect(signInButton()).toHaveProperty("disabled", true);
  });

  it("says why a sign-in was refused, and never sends its spent token again", async () => {
    await openWithCheck();
    act(() => captcha.props?.onToken("token-1"));
    auth.signIn.mockResolvedValueOnce({ error: "The security check ran out before Sign in. Try again.", wrongPassword: false });
    await press();
    expect(auth.signIn).toHaveBeenLastCalledWith("staff@example.com", "secret", "token-1");
    expect(screen.getByRole("alert").textContent).toBe("The security check ran out before Sign in. Try again.");
    // A token works once: Sign in waits for the next one.
    expect(signInButton()).toHaveProperty("disabled", true);
    act(() => captcha.props?.onToken("token-2"));
    auth.signIn.mockResolvedValueOnce({ error: null, wrongPassword: false });
    await press();
    expect(auth.signIn).toHaveBeenLastCalledWith("staff@example.com", "secret", "token-2");
    expect(push).toHaveBeenCalledWith("/");
  });

  it("takes staff to the page they asked for once signed in", async () => {
    await openWithCheck("/login?error=expired&next=%2Fmerchants%3Fstatus%3Dtrial");
    act(() => captcha.props?.onToken("token-1"));
    auth.signIn.mockResolvedValueOnce({ error: null, wrongPassword: false });
    await press();
    expect(push).toHaveBeenCalledWith("/merchants?status=trial");
  });

  // 3 Dec 2026: after a password reset in the merchant app the browser filled
  // the old password in, and the console only said "wrong", with no way out.
  it("says where the password comes from on a wrong password, and opens the reset form from there", async () => {
    await openWithCheck();
    act(() => captcha.props?.onToken("token-1"));
    auth.signIn.mockResolvedValueOnce({ error: "Wrong email or password.", wrongPassword: true });
    await press();
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe(
      "Wrong email or password. It is the same password as the Fermi merchant app. Changed it lately? Use the new one, or reset it.",
    );
    fireEvent.click(screen.getByRole("button", { name: "reset it" }));
    expect(screen.getByRole("heading", { name: "Reset your password" })).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>("Email").value).toBe("staff@example.com");
  });

  it("emails a reset link with its own security token, says so, and goes back with the email kept", async () => {
    await openWithCheck();
    fireEvent.click(screen.getByRole("button", { name: "Forgot password?" }));
    const send = () => screen.getByRole("button", { name: "Email me a reset link" });
    expect(send()).toHaveProperty("disabled", true);
    act(() => captcha.props?.onToken("token-9"));
    auth.sendPasswordReset.mockResolvedValueOnce({ error: null });
    await act(async () => {
      fireEvent.click(send());
    });
    expect(auth.sendPasswordReset).toHaveBeenCalledWith("staff@example.com", "token-9");
    expect(screen.getByRole("status").textContent).toContain("If staff@example.com has a Fermi login, a reset link is on its way.");
    fireEvent.click(screen.getByRole("button", { name: "Back to sign in" }));
    expect(screen.getByLabelText<HTMLInputElement>("Email").value).toBe("staff@example.com");
    expect(signInButton()).toBeTruthy();
  });

  it("says why a reset link was not sent, and waits for a new security token", async () => {
    await openWithCheck();
    fireEvent.click(screen.getByRole("button", { name: "Forgot password?" }));
    act(() => captcha.props?.onToken("token-9"));
    auth.sendPasswordReset.mockResolvedValueOnce({ error: "A reset link was sent a moment ago. Wait a minute, then ask again." });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Email me a reset link" }));
    });
    expect(screen.getByRole("alert").textContent).toBe("A reset link was sent a moment ago. Wait a minute, then ask again.");
    expect(screen.getByRole("button", { name: "Email me a reset link" })).toHaveProperty("disabled", true);
  });
});

describe("while a sign-in runs", () => {
  it("keeps the card, with the button saying so", async () => {
    auth.signIn.mockReturnValueOnce(new Promise(() => {}));
    open("/login", null);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "staff@example.com" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "secret" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    });
    expect(screen.getByRole("button", { name: "Signing in..." })).toHaveProperty("disabled", true);
    expect(screen.getByLabelText<HTMLInputElement>("Email").value).toBe("staff@example.com");
  });
});

describe("signing in with Google", () => {
  it("leaves for Google with the page staff asked for, and says it is on its way", async () => {
    // Leaving never answers: the browser goes to Google.
    auth.signInWithGoogle.mockReturnValueOnce(new Promise(() => {}));
    open("/login?error=expired&next=%2Fleads%3Ftab%3Dnew", null);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    });
    expect(auth.signInWithGoogle).toHaveBeenCalledWith("/leads?tab=new");
    expect(screen.getByRole("button", { name: "Opening Google..." })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: "Sign in" })).toHaveProperty("disabled", true);
  });

  it("says so when Google could not be opened, and lets staff try again", async () => {
    auth.signInWithGoogle.mockResolvedValueOnce({ error: "Could not reach the sign-in server. Check the connection, then try again." });
    open("/login", null);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    });
    expect(screen.getByRole("alert").textContent).toBe("Could not reach the sign-in server. Check the connection, then try again.");
    expect(screen.getByRole("button", { name: "Continue with Google" })).toHaveProperty("disabled", false);
  });

  it("says when staff came back from Google without a sign-in", () => {
    open("/login?error=google", null);
    expect(screen.getByRole("alert").textContent).toBe("Google sign-in did not finish. Try again, or sign in with your password.");
  });
});

describe("the password box", () => {
  it("shows what was typed on the eye button, and hides it again", () => {
    open("/login", null);
    const password = screen.getByLabelText<HTMLInputElement>("Password");
    expect(password.type).toBe("password");
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(password.type).toBe("text");
    fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(password.type).toBe("password");
  });

  it("says when Caps Lock is on while typing the password", () => {
    open("/login", null);
    const password = screen.getByLabelText("Password");
    fireEvent.keyUp(password, { key: "A", modifierCapsLock: true });
    expect(screen.getByText("Caps Lock is on")).toBeTruthy();
    fireEvent.keyUp(password, { key: "a", modifierCapsLock: false });
    expect(screen.queryByText("Caps Lock is on")).toBeNull();
  });
});
