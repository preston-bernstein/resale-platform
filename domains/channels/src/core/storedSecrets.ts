import { z } from 'zod';
import type { Tier1AppConfigPayload } from './tier1AuthConfig.js';

// WHY: these check what comes out of an encrypted database column before the code trusts it.

/** The decrypted contents of a stored marketplace credential. */
export const oauthTokenSchema: z.ZodType<OAuthTokenPayload> = z.object({
  accessToken: z.string(),
  refreshToken: z.string().optional(),
  expiresInSeconds: z.number().optional(),
  scopes: z.array(z.string()).optional(),
});

export interface OAuthTokenPayload {
  accessToken: string;
  refreshToken?: string | undefined;
  expiresInSeconds?: number | undefined;
  scopes?: string[] | undefined;
}

export const tier1AppConfigSchema: z.ZodType<Tier1AppConfigPayload> = z.object({
  clientId: z.string(),
  clientSecret: z.string().optional(),
  ruName: z.string().optional(),
  shopId: z.string().optional(),
  scopes: z.string().optional(),
  userAgent: z.string().optional(),
});
