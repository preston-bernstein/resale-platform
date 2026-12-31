import { z } from 'zod';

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
