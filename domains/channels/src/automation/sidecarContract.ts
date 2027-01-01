import type { z } from 'zod';
import type { ChannelId } from '#product/coreTypes.js';

export interface SidecarClientConfig {
  channel: ChannelId;
  baseUrl: string;
  token?: string | undefined;
  timeoutMs?: number | undefined;
  fetchImpl?: typeof fetch | undefined;
}

export interface SidecarProfile {
  /** Browser profile directory on the sidecar host. Omit for a throwaway context. */
  userDataDir?: string;
  namespace: string;
}

export interface SidecarFile {
  name: string;
  mimeType: string;
  bytes: Buffer;
}

export interface CapturedResponse {
  url: string;
  status: number;
  contentType: string | null;
  capturedAt: string;
  body: string | null;
}

export interface ChallengeSolved {
  kind: string | null;
  method: string;
  elapsedS: number;
  attempts: number;
}

export interface SidecarClient {
  createContext: (profile: SidecarProfile) => Promise<string>;
  createPage: (contextId: string) => Promise<string>;
  navigate: (pageId: string, url: string) => Promise<{ status: number; url: string }>;
  content: (pageId: string) => Promise<string>;
  fill: (pageId: string, selector: string, value: string) => Promise<void>;
  click: (pageId: string, selector: string) => Promise<{ url: string }>;
  upload: (pageId: string, selector: string, files: readonly SidecarFile[]) => Promise<number>;
  solveChallenge: (pageId: string, interaction?: 'click' | 'none') => Promise<ChallengeSolved>;
  startNetworkCapture: (
    pageId: string,
    params: { urlPattern: string; matchType?: 'substring' | 'regex'; maxResponses?: number },
  ) => Promise<{ maxResponses: number }>;
  networkCapture: (pageId: string) => Promise<{
    responses: readonly CapturedResponse[];
    truncated: boolean;
  }>;
  stopNetworkCapture: (pageId: string) => Promise<void>;
  closeContext: (contextId: string) => Promise<void>;
}

export interface SidecarTransport {
  call: (method: string, path: string, body?: unknown) => Promise<Response>;
  json: <T>(method: string, path: string, schema: z.ZodType<T>, body?: unknown) => Promise<T>;
}
