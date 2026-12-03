import { describe, it, expect } from 'vitest';
import { getUmamiConfig, injectUmami } from '../src/server/analytics.js';

const ID = '123e4567-e89b-12d3-a456-426614174000';
const URL_ = 'https://stats.pulsation.cloud/script.js';
const html = '<html><head><title>x</title></head><body></body></html>';

describe('Umami server-side injection', () => {
  it('is disabled without env', () => {
    expect(getUmamiConfig({})).toBeNull();
    expect(injectUmami(html, {})).toBe(html);
  });

  it('ignores placeholder / invalid website id', () => {
    expect(getUmamiConfig({ UMAMI_SCRIPT_URL: URL_, UMAMI_WEBSITE_ID: 'REPLACE_ME' })).toBeNull();
  });

  it('rejects non-http script URLs', () => {
    expect(getUmamiConfig({ UMAMI_SCRIPT_URL: 'javascript:alert(1)', UMAMI_WEBSITE_ID: ID })).toBeNull();
  });

  it('injects the script before </head>', () => {
    const out = injectUmami(html, { UMAMI_SCRIPT_URL: URL_, UMAMI_WEBSITE_ID: ID });
    expect(out).toContain(`<script defer src="${URL_}" data-website-id="${ID}"></script>`);
    expect(out.indexOf('data-website-id')).toBeLessThan(out.indexOf('</head>'));
  });
});
