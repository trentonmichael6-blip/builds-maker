/**
 * Stands in for the @sentry packages while the sentry feature flag is off (config/webpack.ts), so
 * people don't download an error reporter that never reports.
 */
import type * as Sentry from '@sentry/react';
import { noop } from './functions';

export const init = noop;
export const setTag = noop;
export const setUser = noop;
export const captureException = noop;
export const withScope = noop;
export const browserTracingIntegration = noop;
export const getClient: typeof Sentry.getClient = () => undefined;
export const withProfiler = <T>(component: T) => component;
export const startSpan = <T>(_options: unknown, run: () => T) => run();
