import { describe, it, expect, afterEach } from 'vitest';
import { app } from '../src/server/app.js';

describe('Hono API Routes & Multi-Tenant Security', () => {
  it('GET /api/health returns 200 OK', async () => {
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('ok');
    expect(body.service).toBe('logicam-api');
  });

  describe('GET /api/auth/demo-accounts', () => {
    const originalDemo = process.env.DEMO_MODE;
    const originalNodeEnv = process.env.NODE_ENV;
    afterEach(() => {
      if (originalDemo === undefined) delete process.env.DEMO_MODE;
      else process.env.DEMO_MODE = originalDemo;
      if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = originalNodeEnv;
    });

    it('returns 404 when DEMO_MODE is not enabled (default)', async () => {
      delete process.env.DEMO_MODE;
      process.env.NODE_ENV = 'production';
      const res = await app.request('/api/auth/demo-accounts');
      expect(res.status).toBe(404);
    });

    it('returns 404 when DEMO_MODE=false', async () => {
      process.env.DEMO_MODE = 'false';
      const res = await app.request('/api/auth/demo-accounts');
      expect(res.status).toBe(404);
    });

    it('returns 4 fictitious demo accounts when DEMO_MODE=true', async () => {
      process.env.DEMO_MODE = 'true';
      const res = await app.request('/api/auth/demo-accounts');
      expect(res.status).toBe(200);
      const accounts = await res.json();
      expect(Array.isArray(accounts)).toBe(true);
      expect(accounts.length).toBe(4);
      expect(accounts.map((a: any) => a.role)).toContain('SUPER_ADMIN');
      expect(accounts.map((a: any) => a.role)).toContain('ORG_ADMIN');
      expect(accounts.map((a: any) => a.role)).toContain('MEMBER');
    });

    it('returns accounts when NODE_ENV=demo', async () => {
      delete process.env.DEMO_MODE;
      process.env.NODE_ENV = 'demo';
      const res = await app.request('/api/auth/demo-accounts');
      expect(res.status).toBe(200);
    });
  });

  it('POST /api/auth/login rejects empty payload with 400', async () => {
    const res = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });

  it('GET /api/fleet rejects unauthenticated requests with 401', async () => {
    const res = await app.request('/api/fleet');
    expect(res.status).toBe(401);
  });

  it('GET /api/fleet/drivers rejects unauthenticated requests with 401', async () => {
    const res = await app.request('/api/fleet/drivers');
    expect(res.status).toBe(401);
  });

  it('GET /api/organizations rejects unauthenticated requests with 401', async () => {
    const res = await app.request('/api/organizations');
    expect(res.status).toBe(401);
  });

  it('GET /api/admin/overview rejects unauthenticated requests with 401', async () => {
    const res = await app.request('/api/admin/overview');
    expect(res.status).toBe(401);
  });
});
