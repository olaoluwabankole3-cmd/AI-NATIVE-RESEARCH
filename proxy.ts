import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );

          response = NextResponse.next({ request });

          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Refresh auth cookies when possible. A temporary Auth outage should not
  // turn public routes into 500s; protected handlers still verify getUser()
  // independently and will reject missing/expired sessions.
  try {
    const { data } = await supabase.auth.getClaims();
    const path = request.nextUrl.pathname;
    // Keep shared community links intact across sign-in, sign-up and email confirmation.
    // Only carry the community path, never caller-supplied redirect parameters.
    if (!data?.claims?.sub && /^\/communities\/[^/]+\/?$/.test(path)) {
      const login = new URL("/sign-in", request.url);
      login.searchParams.set("redirect", path);
      const redirect = NextResponse.redirect(login);
      redirect.headers.set("Cache-Control", "private, no-store");
      response.cookies.getAll().forEach(cookie => redirect.cookies.set(cookie));
      return redirect;
    }
  } catch {
    // Fail open only for public page rendering, never for protected operations.
  }

  return response;
}

export const config = {
  matcher: [
    // Health endpoints must remain lightweight even during an Auth outage.
    "/((?!api/(?:health|ready)(?:/|$)|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
