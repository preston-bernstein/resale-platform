import type {
  CapturedResponse,
  ChallengeSolved,
  SidecarClient,
  SidecarTransport,
} from './sidecarContract.js';
import { captureSchema, captureStartSchema, challengeSchema, pagePath } from './sidecarWire.js';

type CaptureApi = Pick<
  SidecarClient,
  'solveChallenge' | 'startNetworkCapture' | 'networkCapture' | 'stopNetworkCapture'
>;
type JsonReader = Pick<SidecarTransport, 'json'>;

export function capturePageApi({ call, json }: SidecarTransport): CaptureApi {
  return {
    solveChallenge: (pageId, interaction = 'click') =>
      solveChallenge({ json }, pageId, interaction),
    startNetworkCapture: (pageId, params) => startCapture({ json }, pageId, params),
    networkCapture: (pageId) => readCapture({ json }, pageId),
    stopNetworkCapture: (pageId) =>
      call('DELETE', pagePath(pageId, 'network-capture')).then(() => undefined),
  };
}

async function solveChallenge(
  { json }: JsonReader,
  pageId: string,
  interaction: 'click' | 'none',
): Promise<ChallengeSolved> {
  const res = await json('POST', pagePath(pageId, 'solve-challenge'), challengeSchema, {
    interaction,
  });
  return {
    kind: res.kind,
    method: res.method,
    elapsedS: res.elapsed_s,
    attempts: res.attempts,
  };
}

async function startCapture(
  { json }: JsonReader,
  pageId: string,
  params: { urlPattern: string; matchType?: 'substring' | 'regex'; maxResponses?: number },
): Promise<{ maxResponses: number }> {
  const body = {
    url_pattern: params.urlPattern,
    match_type: params.matchType ?? 'substring',
    ...(params.maxResponses === undefined ? {} : { max_responses: params.maxResponses }),
  };
  const res = await json('POST', pagePath(pageId, 'network-capture'), captureStartSchema, body);
  return { maxResponses: res.max_responses };
}

async function readCapture(
  { json }: JsonReader,
  pageId: string,
): Promise<{ responses: readonly CapturedResponse[]; truncated: boolean }> {
  const res = await json('GET', pagePath(pageId, 'network-capture'), captureSchema);
  return {
    truncated: res.truncated,
    responses: res.responses.map((r) => ({
      url: r.url,
      status: r.status,
      contentType: r.content_type,
      capturedAt: r.captured_at,
      body: r.body,
    })),
  };
}
