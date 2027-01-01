import { z } from 'zod';

export const contextPath = (contextId: string) => `/v1/contexts/${encodeURIComponent(contextId)}`;
export const pagePath = (pageId: string, action: string) =>
  `/v1/pages/${encodeURIComponent(pageId)}/${action}`;

export const contextSchema = z.object({ context_id: z.string().min(1) });
export const pageSchema = z.object({ page_id: z.string().min(1) });
export const navigatedSchema = z.object({ status: z.number(), url: z.string() });
export const contentSchema = z.object({ content: z.string() });
export const clickedSchema = z.object({ url: z.string() });
export const uploadedSchema = z.object({ uploaded: z.number() });
export const challengeSchema = z.object({
  kind: z.string().nullable(),
  method: z.string(),
  elapsed_s: z.number(),
  attempts: z.number().int(),
});
export const captureStartSchema = z.object({ max_responses: z.number().int() });
const captureResponseSchema = z.object({
  url: z.string(),
  status: z.number().int(),
  content_type: z.string().nullable(),
  captured_at: z.string(),
  body: z.string().nullable(),
});
export const captureSchema = z.object({
  responses: z.array(captureResponseSchema),
  truncated: z.boolean(),
});
