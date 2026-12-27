"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { PageSkeleton } from "@scheniders/ui/skeletons";

import { useAuth } from "@/components/auth/auth-provider";
import { AccessDenied } from "@/components/auth/access-denied";
import { useAppPath } from "@/hooks/use-app-path";
import { useLanguage } from "@/hooks/use-language";
import { ConnectionLost } from "@/components/auth/connection-lost";
import { AccountNotProvisioned } from "@/components/auth/account-not-provisioned";
import {
    UserRole,
    PermissionKey,
    hasRole,
    hasPermission
} from "@/lib/permissions";
import { googleEmailOf } from "@/lib/auth/own-google";
import { canAccessRoute, isRestrictedRoute } from "@/lib/route-permissions";

export interface RoleGuardProps {
    children: React.ReactNode;
    allowedRoles?: UserRole[];
    requiredPermission?: PermissionKey;
    fallback?: React.ReactNode;
}

export function RoleGuard({
    children,
    allowedRoles,
    requiredPermission,
    fallback = null
}: RoleGuardProps) {
    const { user, role: contextRole, permissions, isLoading } = useAuth();
    const role = contextRole as UserRole;

    if (isLoading) return null;

    if (!role) return <>{fallback}</>;

    let hasAccess = true;

    if (allowedRoles && !hasRole(role, allowedRoles)) {
        hasAccess = false;
    }

    // Dynamic Permission Check
    if (requiredPermission) {
        // If we have dynamic permissions loaded, check them
        if (permissions && permissions.length > 0) {
            if (!permissions.includes(requiredPermission)) {
                hasAccess = false;
            }
        } else {
            // Fallback to static check if dynamic not loaded (should generally not happen if auth provider is working)
            if (!hasPermission(role, requiredPermission)) {
                hasAccess = false;
            }
        }
    }

    return hasAccess ? <>{children}</> : <>{fallback}</>;
}

export function PageGuard({
    children,
    allowedRoles,
    requiredPermission
}: {
    children: React.ReactNode;
    allowedRoles?: UserRole[];
    requiredPermission?: PermissionKey
}) {
    const { user, role: contextRole, permissions, isLoading, profileLoaded, profileMissing, connectionLost, retryAuth, signOut } = useAuth();
    const router = useRouter();
    const pathname = useAppPath();
    const [isRetrying, setIsRetrying] = useState(false);
    const { t } = useLanguage();

    // Console log removed to prevent clogging the browser console

    // Use effect to handle redirect if needed (for auth)
    useEffect(() => {
        if (!isLoading && !user) {
            router.push("/login");
        }
    }, [user, isLoading, router]);

    const role = contextRole as UserRole;

    // Ask again now, instead of waiting for the next automatic try.
    const handleRetry = async () => {
        setIsRetrying(true);
        await retryAuth();
        setIsRetrying(false);
    };

    // The server could not be asked who this is and the device remembers
    // nothing: say so. The provider keeps asking and opens the page itself.
    if (connectionLost && !profileLoaded) {
        return <ConnectionLost retrying={isRetrying} onRetry={() => void handleRetry()} />;
    }

    // Until the user and their tenant role are known, a page that some roles may
    // not open is withheld; every other page renders immediately so the chrome
    // appears at once and the page shows its own skeleton. The useEffect above
    // still redirects if the user turns out to be unauthenticated.
    if (isLoading || !user || !profileLoaded) {
        return isRestrictedRoute(pathname) ? <PageSkeleton /> : <>{children}</>;
    }

    // Invite-only: signed in (e.g. via Google) but no account is provisioned —
    // show the branded "not set up yet" screen with a contact-admin path.
    if (user && profileMissing) {
        return <AccountNotProvisioned email={user.email} withGoogle={googleEmailOf(user) !== null} onSignOut={() => { void signOut(); }} />;
    }

    let allowed = true;

    if (role) {
        if (!canAccessRoute(pathname, role, permissions)) allowed = false;
        if (allowedRoles && !hasRole(role, allowedRoles)) allowed = false;

        if (requiredPermission) {
            if (permissions && permissions.length > 0) {
                if (!permissions.includes(requiredPermission)) allowed = false;
            } else {
                if (!hasPermission(role, requiredPermission)) allowed = false;
            }
        }
    } else {
        allowed = false; // No role = no access to protected pages
    }

    if (!allowed) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-[var(--background)] p-4">
                <div className="max-w-md w-full">
                    <AccessDenied />
                    {/* Show retry button if user exists but no role (auth might have failed) */}
                    {user && !role && (
                        <div className="mt-6 text-center">
                            <p className="text-sm text-muted mb-4">
                                <bdi>{t("auth.denied.retryHint")}</bdi>
                            </p>
                            <button
                                onClick={handleRetry}
                                disabled={isRetrying}
                                className="px-6 py-3 bg-[#1E1E1E] text-white dark:bg-white dark:text-[#1E1E1E] rounded-xl text-sm font-semibold transition-opacity hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                <bdi>{isRetrying ? t("auth.denied.retrying") : t("auth.denied.retry")}</bdi>
                            </button>
                        </div>
                    )}
                </div>
            </div>
        );
    }

    return <>{children}</>;
}
