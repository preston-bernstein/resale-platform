import { z } from 'zod';

const errorBodySchema = z.object({ message: z.string().optional(), error: z.string().optional() });

/** Calls the operator API and parses the reply, so nothing unvalidated reaches the app. */
export async function apiRequest<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
  init?: RequestInit,
): Promise<z.output<Schema>> {
  const res = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });
  if (!res.ok) throw new Error(await errorMessage(res));
  const parsed = schema.safeParse(await res.json());
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  const where = issue ? ` (${issue.path.join('.') || 'body'}: ${issue.message})` : '';
  throw new Error(`Unexpected response from ${path.replace(/\?.*$/, '')}${where}`);
}

async function errorMessage(res: Response): Promise<string> {
  const fallback = `HTTP ${res.status}`;
  try {
    const body = errorBodySchema.parse(await res.json());
    return body.message ?? body.error ?? fallback;
  } catch {
    // WHY: the error body may not be JSON, so the status text stays as the message.
    return fallback;
  }
}
