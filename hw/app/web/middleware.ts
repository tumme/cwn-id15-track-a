import { NextResponse, type NextRequest } from 'next/server';

type Role = 'staff' | 'reviewer' | 'admin';

const ROUTE_ROLES: Array<{ prefix: string; roles: readonly Role[] }> = [
  { prefix: '/submit', roles: ['staff'] },
  { prefix: '/results', roles: ['staff', 'reviewer'] },
  { prefix: '/report', roles: ['reviewer'] },
  { prefix: '/telemetry', roles: ['admin'] },
  { prefix: '/compare', roles: ['staff', 'reviewer'] },
];

function decodePayload(cookieValue: string): { role?: string; exp?: number } | null {
  const split = cookieValue.lastIndexOf('.');
  if (split < 1) return null;
  const payload = cookieValue.slice(0, split);
  try {
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    const json = atob(padded);
    return JSON.parse(json) as { role?: string; exp?: number };
  } catch {
    return null;
  }
}

export function middleware(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;
  const rule = ROUTE_ROLES.find((entry) => pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`));
  if (!rule) return NextResponse.next();

  const token = request.cookies.get('sg_session')?.value;
  if (!token) {
    return NextResponse.redirect(new URL('/login', request.url));
  }
  const decoded = decodePayload(token);
  if (!decoded || typeof decoded.exp !== 'number' || decoded.exp <= Math.floor(Date.now() / 1000)) {
    return NextResponse.redirect(new URL('/login', request.url));
  }
  if (!decoded.role || !rule.roles.includes(decoded.role as Role)) {
    return NextResponse.redirect(new URL('/login?denied=1', request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/submit/:path*', '/results/:path*', '/report/:path*', '/telemetry/:path*', '/compare/:path*'],
};
