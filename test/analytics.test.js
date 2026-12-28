import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { posthog } from 'posthog-js/dist/module.slim.no-external';

vi.mock('posthog-js/dist/module.slim.no-external', () => ({
  posthog: { init: vi.fn(), register: vi.fn(), capture: vi.fn() },
}));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv('VITE_POSTHOG_KEY', 'test-key');
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('window', new EventTarget());
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each(['?untrack', '?fps&untrack'])('skips analytics with %s', async (search) => {
  vi.stubGlobal('location', new URL(search, 'https://bellamy.stayputgames.com/play'));
  const { track } = await import('../src/analytics.js');

  track('$pageview');
  await vi.dynamicImportSettled();

  expect(posthog.init).not.toHaveBeenCalled();
});

it('tracks the pageview with an unrelated query parameter', async () => {
  vi.stubGlobal('location', new URL('?fps', 'https://bellamy.stayputgames.com/play'));
  const { track } = await import('../src/analytics.js');

  track('$pageview');
  await vi.dynamicImportSettled();

  expect(posthog.capture).toHaveBeenCalledWith('$pageview', undefined, undefined);
});

it('never asks PostHog where the player is', async () => {
  vi.stubGlobal('location', new URL('https://bellamy.stayputgames.com/play'));
  const { track } = await import('../src/analytics.js');

  track('$pageview');
  await vi.dynamicImportSettled();

  expect(posthog.register).toHaveBeenCalledWith(expect.objectContaining({ $geoip_disable: true }));
});
