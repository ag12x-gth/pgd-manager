import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";

export default auth((req) => {
    const isLoggedIn = !!req.auth;
    const isAuthPage = req.nextUrl.pathname.startsWith("/login");
    const isApiHealth = req.nextUrl.pathname === "/api/health";
    const isApiAuth = req.nextUrl.pathname.startsWith("/api/auth");
    const isPublicAsset =
        req.nextUrl.pathname.startsWith("/_next") ||
        req.nextUrl.pathname.includes(".");

    // Allow public routes
    if (isApiHealth || isApiAuth || isPublicAsset) {
        return NextResponse.next();
    }

    // Redirect logged-in users away from login page
    if (isLoggedIn && isAuthPage) {
        return NextResponse.redirect(new URL("/dashboard", req.nextUrl));
    }

    // Redirect non-logged-in users to login
    if (!isLoggedIn && !isAuthPage) {
        return NextResponse.redirect(new URL("/login", req.nextUrl));
    }

    return NextResponse.next();
});

export const config = {
    matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
