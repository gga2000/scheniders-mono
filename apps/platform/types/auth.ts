// =============================================
// AUTH DOMAIN TYPES
// =============================================

import type { User, Session, AuthError } from "@supabase/supabase-js";
import type { UserRole } from "@/lib/permissions";
import type { GoogleLinkStart } from "@/lib/link-google-client";

export interface UserProfile {
    id: string;
    email: string;
    display_name: string | null;
    role: string;
    avatar_url: string | null;
    is_active?: boolean;
    last_login_at?: string | null;
    current_tenant_id?: string | null;
}

export interface AuthContextType {
    user: User | null;
    session: Session | null;
    /**
     * The user's role in the current tenant (`tenant_members.role`), or
     * `super_admin` for platform staff; null when they have no active
     * membership there. `profile.role` is the global column and must not be
     * used for authorization.
     */
    role: UserRole | null;
    profile: UserProfile | null;
    /** `role_permissions` for `role`, with the user's `user_permissions` overrides applied. */
    permissions: string[];
    tenantId: string | null;
    isLoading: boolean;
    profileLoaded: boolean;
    profileMissing: boolean; // signed in, but no user_profiles row (unprovisioned / not invited)
    /**
     * The server could not be asked who this user is (no answer, or a failed
     * read). The app then runs on what the device remembers, or shows the
     * connection screen when it remembers nothing, and keeps asking.
     */
    connectionLost: boolean;
    clientReady: boolean; // Supabase client's internal session ready (not just React state)
    signIn: (email: string, password: string, captchaToken?: string) => Promise<{ error: AuthError | null }>;
    signOut: () => Promise<void>;
    resetPassword: (email: string, captchaToken?: string) => Promise<{ error: AuthError | null }>;
    /** `pickAccount`: Google asks which of its accounts, also where it would go straight on with the last one. */
    signInWithGoogle: (returnTo?: string, options?: { pickAccount?: boolean }) => Promise<{ error: AuthError | null }>;
    /**
     * Links Google to this account, once the session proved it is the owner
     * (lib/link-google-client.ts): `step_up` asks for the "Confirm it's you"
     * dialog, then call again with its token.
     */
    linkGoogle: (stepUpToken?: string) => Promise<GoogleLinkStart>;
    googleLinked: boolean;
    refreshProfile: () => Promise<void>;
    retryAuth: () => Promise<{ error: unknown }>;
    /**
     * A support staff member's look-only "view as merchant" sign-in: null for
     * everyone else. `expiresAt` is when the 30-minute look ends; null once it
     * has ended (the app then shows only the ended screen).
     */
    supportView: SupportViewState | null;
}

export interface SupportViewState {
    expiresAt: string | null;
}
