import { createRemoteJWKSet, jwtVerify, errors as joseErrors, type JWTPayload } from 'jose';
import { errors } from '@strapi/utils';
import type { Core } from '@strapi/strapi';
import type { Context } from 'koa';

import { coerceRole, type UserRole } from './capabilities';

const { UnauthorizedError } = errors;

/** Claims put on the token by `definePayload` in apps/web/src/lib/auth.ts. */
export interface BetterAuthCredentials {
  id: string;
  email: string;
  name?: string;
  role: UserRole;
}

function getBearerToken(ctx: Context): string | null {
  const header = ctx.request.header.authorization;
  if (!header) return null;

  const [scheme, token] = header.split(/\s+/);
  if (!token || scheme.toLowerCase() !== 'bearer') return null;

  return token;
}

function isBetterAuthCredentials(payload: JWTPayload): payload is JWTPayload & BetterAuthCredentials {
  return typeof payload.id === 'string' && typeof payload.email === 'string';
}

/**
 * A Strapi content-api auth strategy that trusts JWTs minted by Better Auth.
 *
 * Tokens are signed with EdDSA by the Next.js app and verified here against its
 * published JWKS, so no shared symmetric secret ever crosses the boundary.
 *
 * This is registered *after* the users-permissions strategy, which is what makes
 * the two coexist:
 *   - No Authorization header  -> users-permissions authenticates as the Public
 *                                 role and this strategy is never consulted.
 *   - A Better Auth JWT        -> users-permissions fails to verify it against
 *                                 its own JWT_SECRET, reports `authenticated:
 *                                 false`, and Strapi falls through to here.
 */
export function createBetterAuthStrategy(strapi: Core.Strapi) {
  const authUrl = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';
  const jwksUrl = process.env.BETTER_AUTH_JWKS_URL ?? `${authUrl}/api/auth/jwks`;
  const audience = process.env.BETTER_AUTH_JWT_AUDIENCE ?? 'strapi';

  // Fetches and caches the signing keys, re-fetching when an unknown `kid`
  // shows up (subject to a cooldown), so key rotation needs no restart.
  const jwks = createRemoteJWKSet(new URL(jwksUrl));

  return {
    name: 'better-auth-jwt',

    async authenticate(ctx: Context) {
      const token = getBearerToken(ctx);
      if (!token) {
        return { authenticated: false };
      }

      try {
        const { payload } = await jwtVerify(token, jwks, {
          issuer: authUrl,
          audience,
        });

        if (!isBetterAuthCredentials(payload)) {
          return { authenticated: false };
        }

        const credentials: BetterAuthCredentials = {
          id: payload.id,
          email: payload.email,
          name: typeof payload.name === 'string' ? payload.name : undefined,
          role: coerceRole(payload.role),
        };

        // Exposed for controllers and policies. Deliberately *not* `ctx.state.user`,
        // which plugins expect to be a users-permissions entity.
        ctx.state.betterAuth = credentials;

        return {
          authenticated: true,
          credentials,
          // Field-level filtering is driven by `verify` below rather than a CASL
          // ability, so relation sanitization asks this strategy directly.
          ability: null,
        };
      } catch (error) {
        // A token we cannot verify is simply not ours — let Strapi answer 401
        // rather than surfacing crypto errors to the caller.
        if (error instanceof joseErrors.JOSEError) {
          strapi.log.debug(`better-auth-jwt: rejected token (${error.code})`);
          return { authenticated: false };
        }
        throw error;
      }
    },

    /**
     * Establishes only that the caller is who the token says they are.
     *
     * This used to carry the whole authorization policy — read for everyone,
     * write for a list of roles from an env var. That could not express the
     * rule this LMS actually needs: "an instructor, but only on the courses
     * they staff, and only for the capabilities that grant carries." A
     * role-name check at the strategy layer has no course in scope and no
     * grant to read, so it could only ever be right by accident.
     *
     * Authorization now lives in the route policies under `src/policies`,
     * which resolve `getCoursePermissions` per request. What remains here is
     * authentication: a valid token means a valid session, nothing more.
     */
    async verify(auth: { credentials: unknown }) {
      const credentials = auth.credentials as BetterAuthCredentials | undefined;
      if (!credentials) {
        throw new UnauthorizedError();
      }
    },
  };
}
