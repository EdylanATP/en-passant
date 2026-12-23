import { describe, expect, test } from 'bun:test';
import { readFileSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore } from '../server/db';
import { createApp } from '../server/index';
import { CONSENT_KEY, DEFAULT_PREFERENCES, parseConsent, writeConsent } from '../src/lib/consent';

const APP_URL = 'http://127.0.0.1:4173';

function makeDist(extra?: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'enpassant-p4-'));
  mkdirSync(join(dir, 'assets'), { recursive: true });
  writeFileSync(join(dir, 'index.html'), '<!doctype html><title>En Passant</title>');
  writeFileSync(join(dir, 'robots.txt'), 'User-agent: *\nAllow: /\n');
  writeFileSync(join(dir, 'sitemap.xml'), '<urlset></urlset>');
  for (const [name, content] of Object.entries(extra ?? {})) {
    writeFileSync(join(dir, name), content);
  }
  return dir;
}

describe('security headers', () => {
  test('static and API responses carry hardening headers', async () => {
    const distDir = makeDist();
    const store = createStore(':memory:');
    const app = createApp({ store, distDir, env: { APP_URL } });

    for (const path of ['/', '/api/health', '/robots.txt', '/api/nope']) {
      const res = await app.fetch(new Request(`${APP_URL}${path}`));
      expect(res.headers.get('x-content-type-options')).toBe('nosniff');
      expect(res.headers.get('x-frame-options')).toBe('DENY');
      expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
      expect(res.headers.get('permissions-policy')).toContain('camera=()');
      expect(res.headers.get('content-security-policy')).toContain("default-src 'self'");
      expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
      expect(res.headers.get('content-security-policy')).toContain("worker-src 'self' blob:");
      expect(res.headers.get('content-security-policy')).toContain(
        "connect-src 'self' https://lichess.org https://api.chess.com",
      );
      // Plain HTTP local hosting does not send HSTS.
      expect(res.headers.get('strict-transport-security')).toBeNull();
    }

    const legacyHostingFile = await app.fetch(new Request(`${APP_URL}/_headers`));
    expect(legacyHostingFile.status).toBe(404);

    const txt = await app.fetch(new Request(`${APP_URL}/robots.txt`));
    expect(txt.status).toBe(200);
    expect(txt.headers.get('content-type')).toContain('text/plain');
    expect(await txt.text()).toContain('User-agent');
    store.close();
    rmSync(distDir, { recursive: true, force: true });
  });

  test('HTTPS deployments get HSTS', async () => {
    const distDir = makeDist();
    const store = createStore(':memory:');
    const app = createApp({ store, distDir, env: { APP_URL: 'https://enpassant.app' } });
    const res = await app.fetch(new Request('https://enpassant.app/api/health'));
    expect(res.headers.get('strict-transport-security')).toContain('max-age=31536000');
    const cookieRes = await app.fetch(new Request('https://enpassant.app/api/billing/entitlement'));
    expect(cookieRes.headers.get('set-cookie')).toContain('Secure');
    store.close();
    rmSync(distDir, { recursive: true, force: true });
  });
});

describe('launch files', () => {
  test('service worker skips API routes and bumps its cache', () => {
    const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
    expect(sw).toContain("enpassant-v7");
    expect(sw).toContain("url.pathname.startsWith('/api/')");
    expect(sw).toContain("url.pathname === at('sw.js')");
    expect(sw).not.toContain('enpassant-v2');
    // Offline chess needs every piece image and the full engine.
    expect(sw).toContain('pieces/');
    expect(sw).toContain('engine/stockfish.js');
    expect(sw).toContain('engine/stockfish.wasm');
    expect(sw).toContain('icons/icon-maskable-512.png');
    // Paths must work in a subfolder, as on GitHub Pages.
    expect(sw).toContain("new URL('./', self.location.href).pathname");
  });

  test('web manifest uses relative paths so it works in a subfolder', () => {
    const manifest = JSON.parse(readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'));
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
    for (const icon of manifest.icons) {
      expect(icon.src.startsWith('/')).toBe(false);
    }
  });

  test('index.html has SEO, Open Graph and Twitter metadata', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    expect(html).toContain('<title>En Passant');
    expect(html).toContain('name="description"');
    expect(html).toContain('rel="canonical"');
    expect(html).toContain('property="og:title"');
    expect(html).toContain('property="og:description"');
    expect(html).toContain('property="og:image"');
    expect(html).toContain('property="og:image:width"');
    expect(html).toContain('name="twitter:card"');
    expect(html).toContain('rel="icon"');
    expect(html).toContain('rel="manifest"');
  });

  test('robots.txt, sitemap.xml and analytics script exist and are safe by default', () => {
    const robots = readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8');
    expect(robots).toContain('Disallow: /api/');
    expect(robots).toContain('Sitemap:');
    const sitemap = readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8');
    expect(sitemap).toContain('<urlset');
    expect(sitemap).toContain('<loc>https://enpassant.app/</loc>');
    const analytics = readFileSync(new URL('../public/analytics.js', import.meta.url), 'utf8');
    expect(analytics).toContain('enPassantAnalytics');
    expect(analytics).toContain('/api/analytics/collect');
    // The script must not fire a request by itself; the consent gate calls track().
    expect(analytics).not.toContain('.track(');
    expect(analytics).not.toContain('enPassantAnalytics.track');
    const headers = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
    expect(headers).toContain('Content-Security-Policy');
    expect(headers).toContain('X-Frame-Options: DENY');
    expect(headers).toContain('connect-src \'self\' https://lichess.org https://api.chess.com');
  });
});

describe('consent defaults', () => {
  test('optional categories are off until the visitor chooses', () => {
    expect(DEFAULT_PREFERENCES).toEqual({ analytics: false, marketing: false });
    expect(CONSENT_KEY).toBe('enpassant:consent:v1');
    expect(parseConsent(null)).toBeNull();
    expect(parseConsent({ version: 2, analytics: true, marketing: true })).toBeNull();
    expect(parseConsent({ version: 1, analytics: 'yes', marketing: false })).toBeNull();
    const parsed = parseConsent({ version: 1, analytics: false, marketing: false, updatedAt: '2026-01-01T00:00:00.000Z' });
    expect(parsed).toMatchObject({ version: 1, necessary: true, analytics: false, marketing: false });
  });

  test('writeConsent stores the choice and tolerates missing browser APIs', () => {
    const state = writeConsent({ analytics: true, marketing: false });
    expect(state.analytics).toBe(true);
    expect(state.marketing).toBe(false);
    expect(state.necessary).toBe(true);
    expect(typeof state.updatedAt).toBe('string');
  });
});
