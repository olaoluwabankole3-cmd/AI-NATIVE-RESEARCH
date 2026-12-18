import {preview,isPublicPath} from "@/lib/beta";
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const path=request.nextUrl.pathname.replace(/\/+$/,"")||"/";
  if(preview){
    if(["/beta","/privacy","/terms","/cookies","/refunds"].includes(path))return response;
    if(path.startsWith("/api/"))return NextResponse.json({error:"Preview only"},{status:403});
    return NextResponse.redirect(new URL("/beta",request.url));
  }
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

  if(isPublicPath(path))return response;
  const api=path.startsWith("/api/");
  function redirectTo(route:string){
    const target=new URL(route,request.url);
    target.searchParams.set("redirect",path);
    const out=NextResponse.redirect(target);
    out.headers.set("Cache-Control","private, no-store");
    response.cookies.getAll().forEach(c=>out.cookies.set(c));
    return out;
  }
  try{
    const {data}=await supabase.auth.getClaims();
    if(!data?.claims?.sub)return api?NextResponse.json({error:"Sign in first."},{status:401}):redirectTo("/sign-in");
    const status=await supabase.rpc("beta_access_status");
    if(status.error||status.data!=="accepted")return api?NextResponse.json({error:"Beta confirmation required."},{status:403}):redirectTo("/beta");
    response.headers.set("Cache-Control","private, no-store");
    return response;
  }catch{
    return NextResponse.json({error:"Access check unavailable."},{status:503});
  }
}

export const config = {
  matcher: [
    "/api/:path*",
    "/((?!api/(?:health|ready)(?:/|$)|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
