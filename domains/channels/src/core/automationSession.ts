import { z } from 'zod';

const sessionSchema = z.object({
  v: z.literal(1),
  username: z.string().min(1),
  password: z.string().min(1),
  verifiedAt: z.string().datetime().optional(),
});

export type AutomationSession = z.infer<typeof sessionSchema>;

export function encodeSession(session: Omit<AutomationSession, 'v'>): string {
  return JSON.stringify({ v: 1, ...session });
}

/** Returns null for anything that is not a session this code wrote. */
export function decodeSession(raw: string): AutomationSession | null {
  try {
    const parsed = sessionSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function hasVerifiedSession(session: AutomationSession | null): boolean {
  return session?.verifiedAt !== undefined;
}
