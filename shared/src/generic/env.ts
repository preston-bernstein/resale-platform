import { pathToFileURL } from 'node:url';
import { z } from 'zod';

/**
 * Normalizes blank/whitespace-only optional environment variables (e.g. Docker Compose `${VAR:-}`)
 * to `undefined` before applying the inner schema.
 */
export function optionalEnv<TSchema extends z.ZodTypeAny>(schema: TSchema) {
  return z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    schema.optional(),
  );
}

/**
 * Validates environment variables declaratively using a Zod schema.
 */
export function parseEnv<TSchema extends z.ZodTypeAny>(
  schema: TSchema,
  env: NodeJS.ProcessEnv = process.env,
): z.infer<TSchema> {
  const result = schema.safeParse(env);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `${i.path.join('.') || 'env'}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  return result.data;
}

export function isMainModule(importMetaUrl: string, argv1 = process.argv[1]): boolean {
  if (!argv1) return false;
  return importMetaUrl === pathToFileURL(argv1).href;
}
