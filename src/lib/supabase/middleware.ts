import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/env";
import { MFA_REQUIRED_MESSAGE } from "@/lib/auth/auth-assurance";
import { resolveRole } from "@/lib/supabase/roles";
import {
  isHighAssuranceRoute,
  isPathWithin,
  isProtectedAppPath,
} from "@/lib/supabase/middleware-paths";

const AUTH_PATHS = ["/login", "/register"] as const;
const ACCOUNT_RECOVERY_PATH = "/account-recovery";
const MFA_PATH = "/mfa";

function redirectWithSession(destination: URL, sessionResponse: NextResponse) {
  const response = NextResponse.redirect(destination);
  sessionResponse.cookies.getAll().forEach((cookie) => {
    response.cookies.set(cookie);
  });
  for (const header of ["cache-control", "expires", "pragma"] as const) {
    const value = sessionResponse.headers.get(header);
    if (value) response.headers.set(header, value);
  }
  return response;
}

function getReturnPath(request: NextRequest) {
  return `${request.nextUrl.pathname}${request.nextUrl.search}`;
}

function hasPotentialSupabaseCookie(request: NextRequest): boolean {
  return request.cookies.getAll().some(({ name }) =>
    name.startsWith("sb-") ||
    name.includes("supabase-auth-token") ||
    name.includes("supabase.auth.token"),
  );
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  // Match only complete dashboard route segments. This keeps public routes such
  // as /seller-guide, /sellers/:id, and /administrator outside app protection.
  const pathname = request.nextUrl.pathname;

  const isProtected = isProtectedAppPath(pathname);
  const isAuthPage = AUTH_PATHS.some((path) => isPathWithin(pathname, path));
  const isMfaPage = isPathWithin(pathname, MFA_PATH);
  const isAccountRecovery = pathname === ACCOUNT_RECOVERY_PATH;

  // Anonymous visitors on public pages without Supabase auth cookies do not
  // need an external Supabase Auth roundtrip on every navigation.
  if (
    !isProtected &&
    !isAuthPage &&
    !isMfaPage &&
    !isAccountRecovery &&
    !hasPotentialSupabaseCookie(request)
  ) {
    return supabaseResponse;
  }

  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, {
              ...options,
              sameSite: "lax",
              secure: process.env.NODE_ENV === "production",
            }),
          );
          Object.entries(headers).forEach(([name, value]) => {
            supabaseResponse.headers.set(name, value);
          });
        },
      },
    },
  );

  // Refresh session if expired
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isMfaRecovery =
    isAccountRecovery &&
    request.nextUrl.searchParams.get("reason") === "mfa";
  const role = resolveRole(user);

  if (!user && isAccountRecovery) {
    return redirectWithSession(
      new URL("/login", request.url),
      supabaseResponse,
    );
  }

  // Auth identities without a server-controlled role must never fall through
  // to a buyer default or bounce between role dashboards.
  if (
    user &&
    !role &&
    !isAccountRecovery &&
    (isProtected || isAuthPage || isMfaPage)
  ) {
    return redirectWithSession(
      new URL(ACCOUNT_RECOVERY_PATH, request.url),
      supabaseResponse,
    );
  }

  if (user && role && isAccountRecovery && !isMfaRecovery) {
    const dashboardPaths: Record<typeof role, string> = {
      buyer: "/buyer",
      seller: "/seller",
      admin: "/admin",
    };
    return redirectWithSession(
      new URL(dashboardPaths[role], request.url),
      supabaseResponse,
    );
  }

  // Redirect unauthenticated users from protected routes
  if ((isProtected || isMfaPage) && !user) {
    const url = new URL("/login", request.url);
    url.searchParams.set("redirect", getReturnPath(request));
    return redirectWithSession(url, supabaseResponse);
  }

  // Enforce role boundaries BEFORE high-assurance MFA redirects so non-admins
  // visiting /admin or buyers visiting /seller/payments are redirected to
  // their own dashboard rather than prompted to enroll MFA for an unauthorized route.
  if (isPathWithin(pathname, "/admin") && user && role !== "admin") {
    const dashboardPaths: Record<string, string> = {
      buyer: "/buyer",
      seller: "/seller",
      admin: "/admin",
    };
    const fallbackPath = dashboardPaths[role ?? ""] ?? "/buyer";
    return redirectWithSession(
      new URL(fallbackPath, request.url),
      supabaseResponse,
    );
  }

  if (isPathWithin(pathname, "/seller") && user) {
    if (role !== "seller" && role !== "admin") {
      return redirectWithSession(
        new URL("/buyer", request.url),
        supabaseResponse,
      );
    }
  }

  if (isPathWithin(pathname, "/buyer") && user) {
    if (role !== "buyer" && role !== "admin") {
      return redirectWithSession(
        new URL("/seller", request.url),
        supabaseResponse,
      );
    }
  }

  if (user && isHighAssuranceRoute(pathname)) {
    const {
      data: assurance,
      error: assuranceError,
    } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();

    if (assuranceError) {
      console.error("[auth] failed to validate authenticator assurance", {
        pathname,
        authUserId: user.id,
        error: assuranceError.name,
      });
      return redirectWithSession(
        new URL(
          `${MFA_PATH}?message=${encodeURIComponent(MFA_REQUIRED_MESSAGE)}&next=${encodeURIComponent(getReturnPath(request))}`,
          request.url,
        ),
        supabaseResponse,
      );
    }

    if (assurance.currentLevel !== "aal2") {
      const destination = new URL(MFA_PATH, request.url);
      destination.searchParams.set("next", getReturnPath(request));
      destination.searchParams.set("message", MFA_REQUIRED_MESSAGE);
      return redirectWithSession(destination, supabaseResponse);
    }
  }

  // Admin can access any dashboard route without redirect (after AAL2 check above)
  if (role === "admin" && isProtected) {
    return supabaseResponse;
  }

  // Redirect authenticated users away from auth pages (use role-aware path)
  if (isAuthPage && user) {
    const dashboardPaths: Record<string, string> = {
      buyer: "/buyer",
      seller: "/seller",
      admin: "/admin",
    };
    return redirectWithSession(
      new URL(dashboardPaths[role ?? ""] ?? "/buyer", request.url),
      supabaseResponse,
    );
  }

  return supabaseResponse;
}
