// Anonymous counts of how Wibblewom gets played, sent to PostHog so it's clear what's fun.
// Counts go through /ingest on the game's site to the project set by VITE_POSTHOG_KEY. A copy
// opened from a file sends nothing, and neither does a browser that asks not to be tracked.
// Built without the key, none of this is in the game at all.

const KEY = import.meta.env.VITE_POSTHOG_KEY;

// Whether the game's on a website and this visit allows counting.
const allowed = () => location.protocol.startsWith('http')
  && !navigator.globalPrivacyControl
  && navigator.doNotTrack !== '1'
  && !new URLSearchParams(location.search).has('untrack');

async function connect() {
  const { posthog } = await import('posthog-js/dist/module.slim.no-external');
  posthog.init(KEY, {
    api_host: '/ingest',
    ui_host: 'https://us.posthog.com',
    cookieless_mode: 'always',
    // Only what the game sends itself, and nothing loaded from anywhere else.
    autocapture: false,
    capture_pageview: false,
    capture_pageleave: false,
    capture_exceptions: false,
    capture_dead_clicks: false,
    capture_heatmaps: false,
    capture_performance: false,
    disable_session_recording: true,
    disable_surveys: true,
    disable_product_tours: true,
    disable_conversations: true,
    disable_web_experiments: true,
    disable_external_dependency_loading: true,
    advanced_disable_flags: true,
    request_queue_config: { flush_interval_ms: 5000 },
  });
  // vercel.json redirects addresses that end in a slash, and PostHog takes this one without it.
  posthog.analyticsDefaultEndpoint = '/e';
  // Whether the game was opened from a home screen, like an app, or in the browser.
  const app = matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone;
  // Nor does PostHog work out roughly where the player is from their IP address.
  posthog.register({ launched_as: app ? 'app' : 'browser', $geoip_disable: true });
  window.addEventListener('appinstalled', () => track('app_installed'));
  return posthog;
}

let client;
// Send `event` with `properties`, straight away by `beacon` if the page may be on its way out.
export function track(event, properties, { beacon = false } = {}) {
  if (!KEY || !allowed()) return;
  // Counting never gets in the way of playing, so if PostHog can't start, nothing's sent.
  client ??= connect().catch(() => null);
  client.then((posthog) => posthog?.capture(event, properties, beacon ? { send_instantly: true, transport: 'sendBeacon' } : undefined));
}
