import { NextRequest, NextResponse } from 'next/server';

const PUBLIC_PATHS = new Set(['/', '/landing', '/login', '/register']);

function isStaticOrInternalPath(pathname: string): boolean {
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/maps/') ||
    pathname === '/maplibre-gl-worker.mjs' ||
    pathname === '/sw.js' ||
    pathname === '/manifest.json' ||
    pathname === '/robots.txt' ||
    pathname === '/sitemap.xml' ||
    pathname === '/favicon.ico'
  ) {
    return true;
  }
  return /\.[a-zA-Z0-9]{2,8}$/.test(pathname);
}

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (isStaticOrInternalPath(pathname) || PUBLIC_PATHS.has(pathname)) {
    return NextResponse.next();
  }

  const hasSession = request.cookies.get('df_session')?.value === '1';
  const userRole = request.cookies.get('df_role')?.value;
  const setupDone = request.cookies.get('df_setup_done')?.value === '1';
  const demoAllowed =
    process.env.NODE_ENV !== 'production' ||
    process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === 'true';
  const isDemoCookie = request.cookies.get('df_demo')?.value === '1';

  // Routes SuperAdmin strictement réservées à PLATFORM_ADMIN
  if (pathname.startsWith('/admin')) {
    if (!hasSession) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('next', `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
    if (userRole !== 'PLATFORM_ADMIN') {
      return NextResponse.redirect(new URL('/dashboard', request.url));
    }
    return NextResponse.next();
  }

  // Assistant d'onboarding : requiert une session connectée
  if (pathname.startsWith('/setup')) {
    if (!hasSession) {
      return NextResponse.redirect(new URL('/login', request.url));
    }
    return NextResponse.next();
  }

  // Routes applicatives tenant protégées
  if (!hasSession) {
    if (demoAllowed && isDemoCookie) {
      return NextResponse.next();
    }
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  // Tenant authentifié n'ayant pas terminé son setup initial
  if (userRole !== 'PLATFORM_ADMIN' && !setupDone) {
    return NextResponse.redirect(new URL('/setup', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|maps/|maplibre-gl-worker\\.mjs|favicon.ico).*)'],
};
