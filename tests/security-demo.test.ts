import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { isDemoMode, getDemoPin } from '../src/server/config.js';
import { validateNewPin } from '../src/server/auth/pin.js';
import { DEMO_USERS, DEMO_ORGS, DEMO_TEAM_CAPABILITIES, DEMO_TEAM_NAME } from '../src/server/db/demo-accounts.js';

describe('isDemoMode', () => {
  it('is false by default', () => {
    expect(isDemoMode({})).toBe(false);
    expect(isDemoMode({ NODE_ENV: 'production' })).toBe(false);
    expect(isDemoMode({ DEMO_MODE: 'false' })).toBe(false);
    expect(isDemoMode({ DEMO_MODE: '1' })).toBe(false);
  });
  it('is true only for DEMO_MODE=true or NODE_ENV=demo', () => {
    expect(isDemoMode({ DEMO_MODE: 'true' })).toBe(true);
    expect(isDemoMode({ NODE_ENV: 'demo' })).toBe(true);
  });
  it('DEMO_PIN overrides the demo PIN only when valid', () => {
    expect(getDemoPin({})).toBe('1234');
    expect(getDemoPin({ DEMO_PIN: '4821' })).toBe('4821');
    expect(getDemoPin({ DEMO_PIN: 'abc' })).toBe('1234');
  });
});

describe('validateNewPin', () => {
  it('rejects missing / malformed PINs (no more implicit default)', () => {
    expect(validateNewPin(undefined)).not.toBeNull();
    expect(validateNewPin('')).not.toBeNull();
    expect(validateNewPin('12')).not.toBeNull();
    expect(validateNewPin('12345')).not.toBeNull();
    expect(validateNewPin('abcd')).not.toBeNull();
  });
  it('rejects weak PINs unless allowWeak', () => {
    expect(validateNewPin('1234')).not.toBeNull();
    expect(validateNewPin('0000')).not.toBeNull();
    expect(validateNewPin('1234', { allowWeak: true })).toBeNull();
  });
  it('accepts a non-trivial 4-digit PIN', () => {
    expect(validateNewPin('4827')).toBeNull();
    expect(validateNewPin(4827)).toBeNull();
  });
});

describe('seed guard', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('does not touch the database when demo mode is off', async () => {
    vi.stubEnv('DEMO_MODE', 'false');
    vi.stubEnv('NODE_ENV', 'production');
    const { ensureSeedData } = await import('../src/server/db/seed.js');
    // Retourne immédiatement : aucune connexion DB n'est nécessaire.
    await expect(ensureSeedData()).resolves.toBeUndefined();
  });
});

describe('anonymisation', () => {
  it('demo data is clearly fictitious', () => {
    for (const org of Object.values(DEMO_ORGS)) expect(org.name).toMatch(/DÉMO/);
    for (const u of DEMO_USERS) expect(u.email).toMatch(/@demo\.invalid$/);
  });

  it('the real fleet snapshot is no longer in the repository', () => {
    const file = path.resolve(process.cwd(), 'src/server/db/seed-data/initial-fleet.json');
    expect(fs.existsSync(file)).toBe(false);
  });

  it('demo accounts have restricted MEMBER role without destructive capabilities', () => {
    for (const u of DEMO_USERS) {
      expect(u.role).toBe('MEMBER');
      expect(u.org).not.toBeNull();
      expect(u.teamName).toBe(DEMO_TEAM_NAME);
    }
    expect(DEMO_TEAM_CAPABILITIES).not.toContain('fleet:manage');
    expect(DEMO_TEAM_CAPABILITIES).not.toContain('fleet:import');
    expect(DEMO_TEAM_CAPABILITIES).not.toContain('members:manage');
    expect(DEMO_TEAM_CAPABILITIES).not.toContain('settings:manage');
  });
});
