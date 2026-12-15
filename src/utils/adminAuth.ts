import { supabase } from './supabaseClient';

const ADMIN_TOKEN_KEY = 'adminSessionToken';
const LEGACY_AUTH_KEY = 'adminAuth';

let fetchInterceptorInstalled = false;

export function getAdminSessionToken(): string | null {
  try {
    return localStorage.getItem(ADMIN_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAdminSessionToken(token: string): void {
  try {
    localStorage.setItem(ADMIN_TOKEN_KEY, token);
    localStorage.removeItem(LEGACY_AUTH_KEY);
  } catch {
    // ignore storage errors
  }
}

export function clearAdminSession(): void {
  try {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    localStorage.removeItem(LEGACY_AUTH_KEY);
  } catch {
    // ignore
  }
}

export async function getActiveAuthToken(): Promise<string | null> {
  const customToken = getAdminSessionToken();
  if (customToken) return customToken;

  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.access_token) {
      return session.access_token;
    }
  } catch {
    // ignore
  }
  return null;
}

export async function verifyAdminSessionWithServer(): Promise<boolean> {
  // Limpiar bandera antigua insegura si no hay token firmado
  try {
    if (localStorage.getItem(LEGACY_AUTH_KEY) === 'true' && !getAdminSessionToken()) {
      localStorage.removeItem(LEGACY_AUTH_KEY);
    }
  } catch {
    // ignore
  }

  const token = await getActiveAuthToken();
  if (!token) return false;

  try {
    const res = await fetch('/api/admin/session', {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!res.ok) {
      if (getAdminSessionToken() === token) {
        clearAdminSession();
      }
      return false;
    }
    const data = await res.json();
    return Boolean(data?.authenticated);
  } catch {
    return false;
  }
}

export function installAdminFetchInterceptor(): void {
  if (fetchInterceptorInstalled || typeof window === 'undefined') return;
  fetchInterceptorInstalled = true;

  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const isSameOriginApi =
      urlStr.startsWith('/api/') ||
      (typeof window !== 'undefined' && urlStr.startsWith(`${window.location.origin}/api/`));

    if (!isSameOriginApi) {
      return originalFetch(input, init);
    }

    const token = await getActiveAuthToken();
    if (!token) {
      return originalFetch(input, init);
    }

    const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
    if (!headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    return originalFetch(input, { ...init, headers });
  };
}
