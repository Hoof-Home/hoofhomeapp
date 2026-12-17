import { Platform } from 'react-native';

/**
 * Microsoft Clarity for the web app, loaded only after the person chooses Accept on the cookie banner (UK PECR).
 * Phone builds don't load it. All page content is masked, so names, horse notes and invoices are never recorded.
 */
export const CLARITY_ID = 'zu7yjivd4k';
const KEY = 'hh-cookie-consent'; // 'yes' | 'no'

export type Consent = 'yes' | 'no' | null;

const isWeb = Platform.OS === 'web' && typeof window !== 'undefined';
const listeners = new Set<() => void>();
let bannerOpen = false;

export function getConsent(): Consent {
  if (!isWeb) return 'no';
  try {
    const v = window.localStorage.getItem(KEY);
    return v === 'yes' || v === 'no' ? v : null;
  } catch {
    return null;
  }
}

let loaded = false;
function loadClarity() {
  if (!isWeb || loaded || !CLARITY_ID) return;
  loaded = true;
  const w = window as any;
  // Mask everything on the page: Clarity then records layout and clicks, not what's written.
  document.body.setAttribute('data-clarity-mask', 'True');
  w.clarity =
    w.clarity ||
    function (...args: unknown[]) {
      (w.clarity.q = w.clarity.q || []).push(args);
    };
  const s = document.createElement('script');
  s.async = true;
  s.src = 'https://www.clarity.ms/tag/' + CLARITY_ID;
  document.head.appendChild(s);
  w.clarity('consent');
}

function clearClarityCookies() {
  document.cookie.split(';').forEach((c) => {
    const n = c.split('=')[0].trim();
    if (/^(_clck|_clsk)/.test(n)) {
      const host = location.hostname;
      const parent = host.split('.').slice(-3).join('.');
      ['', '; domain=.' + host, '; domain=.' + parent, '; domain=' + host].forEach((d) => {
        document.cookie = n + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + d;
      });
    }
  });
}

function emit() {
  listeners.forEach((l) => l());
}

export function setConsent(v: 'yes' | 'no') {
  if (!isWeb) return;
  try {
    window.localStorage.setItem(KEY, v);
  } catch {}
  bannerOpen = false;
  if (v === 'yes') loadClarity();
  else {
    const w = window as any;
    if (w.clarity) w.clarity('consent', false);
    clearClarityCookies();
  }
  emit();
}

/** Call once when the app starts: loads Clarity if the person already said yes. */
export function startAnalytics() {
  if (getConsent() === 'yes') loadClarity();
}

export function isBannerShown() {
  return isWeb && (bannerOpen || getConsent() === null);
}

/** Opens the cookie banner again (the "Cookie settings" link). */
export function openCookieSettings() {
  if (!isWeb) return;
  bannerOpen = true;
  emit();
}

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}

export const analyticsOnWeb = isWeb;
