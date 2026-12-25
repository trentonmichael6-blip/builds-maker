import builder from 'content-security-policy-builder';
import { type FeatureFlags } from './feature-flags.ts';

const SELF = "'self'";

/**
 * Generate a Content Security Policy directive for a particular DIM environment (beta, release)
 */
export default function csp(
  env: 'release' | 'beta' | 'dev' | 'pr',
  featureFlags: FeatureFlags,
  version: string | undefined,
) {
  const baseCSP: Record<string, string[] | string | boolean> = {
    defaultSrc: ["'none'"],
    scriptSrc: [SELF],
    workerSrc: [SELF],
    styleSrc: [
      SELF,
      // For our inline styles
      "'unsafe-inline'",
      // Google Fonts
      'https://fonts.googleapis.com/',
    ],
    connectSrc: [
      SELF,
      // Community server
      ...(process.env.BUILDS_API_URL ? [process.env.BUILDS_API_URL] : []),
      // Match details
      'https://stats.bungie.net',
      // Bungie.net API
      'https://www.bungie.net',
      // Sentry
      featureFlags.sentry && 'https://sentry.io/api/279673/',
      // Wishlists
      featureFlags.wishLists && 'https://raw.githubusercontent.com',
      featureFlags.wishLists && 'https://gist.githubusercontent.com',
      // Clarity
      featureFlags.clarityDescriptions && 'https://database-clarity.github.io',
      // Stream Deck Plugin
      featureFlags.elgatoStreamDeck && 'ws://localhost:9120',
      featureFlags.elgatoStreamDeck && 'http://localhost:9120',
      // Game2Give
      featureFlags.issueBanner && 'https://bungiefoundation.donordrive.com',
    ].filter((s) => s !== false),
    imgSrc: [
      SELF,
      // Webpack inlines some images
      'data:',
      // Bungie.net images
      'https://www.bungie.net',
      // Video thumbnails
      'https://i.ytimg.com',
    ],
    fontSrc: [
      SELF,
      'data:',
      // Google Fonts
      'https://fonts.gstatic.com',
    ],
    childSrc: [SELF],
    frameSrc: ['https://www.youtube-nocookie.com'],
    objectSrc: SELF,
    // Web app manifest
    manifestSrc: SELF,
    // Injected markup can't repoint relative URLs or post to another origin.
    // None of our forms submit cross-origin.
    baseUri: [SELF],
    formAction: [SELF],
  };

  // Turn on CSP reporting to sentry.io on beta only
  if (featureFlags.sentry && env === 'beta') {
    baseCSP.reportUri = `https://sentry.io/api/279673/csp-report/?sentry_key=1367619d45da481b8148dd345c1a1330&sentry_environment=${env}`;
    if (version) {
      baseCSP.reportUri += `&sentry_release=${version}`;
    }
  }

  return builder({
    directives: baseCSP,
  });
}
