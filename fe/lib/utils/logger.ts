/**
 * Lightweight logger that stays quiet in production builds.
 *
 * `debug`/`info` only print during development, so auth state, tokens and
 * request traces never leak into end-users' browser consoles. `warn`/`error`
 * always print because they signal real problems worth surfacing.
 */
const isDev = process.env.NODE_ENV !== 'production';

export const logger = {
    debug: (...args: unknown[]) => {
        if (isDev) console.log(...args);
    },
    info: (...args: unknown[]) => {
        if (isDev) console.info(...args);
    },
    warn: (...args: unknown[]) => {
        console.warn(...args);
    },
    error: (...args: unknown[]) => {
        console.error(...args);
    },
};
