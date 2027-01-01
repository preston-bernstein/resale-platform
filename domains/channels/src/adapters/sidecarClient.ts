import { capturePageApi } from './sidecarCapture.js';
import type {
  CapturedResponse,
  ChallengeSolved,
  SidecarClient,
  SidecarClientConfig,
  SidecarFile,
  SidecarProfile,
  SidecarTransport,
} from './sidecarContract.js';
import { createTransport } from './sidecarTransport.js';
import {
  clickedSchema,
  contentSchema,
  contextPath,
  contextSchema,
  navigatedSchema,
  pagePath,
  pageSchema,
  uploadedSchema,
} from './sidecarWire.js';

export type {
  CapturedResponse,
  ChallengeSolved,
  SidecarClient,
  SidecarClientConfig,
  SidecarFile,
  SidecarProfile,
};

type ContextApi = Pick<SidecarClient, 'createContext' | 'createPage' | 'closeContext'>;
type PageApi = Omit<SidecarClient, keyof ContextApi>;

export function createSidecarClient(config: SidecarClientConfig): SidecarClient {
  const transport = createTransport(config);
  return { ...contextApi(transport), ...pageApi(transport) };
}

function contextApi({ call, json }: SidecarTransport): ContextApi {
  return {
    async createContext(profile) {
      const body = {
        ...(profile.userDataDir ? { user_data_dir: profile.userDataDir } : {}),
        namespace: profile.namespace,
      };
      return (await json('POST', '/v1/contexts', contextSchema, body)).context_id;
    },
    async createPage(contextId) {
      const created = await json('POST', `${contextPath(contextId)}/pages`, pageSchema);
      return created.page_id;
    },
    async closeContext(contextId) {
      await call('DELETE', contextPath(contextId));
    },
  };
}

function toWireFile(file: SidecarFile) {
  return {
    name: file.name,
    mime_type: file.mimeType,
    content_base64: file.bytes.toString('base64'),
  };
}

function pageApi(transport: SidecarTransport): PageApi {
  const { call, json } = transport;
  return {
    navigate: (pageId, url) => json('POST', pagePath(pageId, 'navigate'), navigatedSchema, { url }),
    async content(pageId) {
      return (await json('GET', pagePath(pageId, 'content'), contentSchema)).content;
    },
    async fill(pageId, selector, value) {
      await call('POST', pagePath(pageId, 'fill'), { selector, value });
    },
    click: (pageId, selector) =>
      json('POST', pagePath(pageId, 'click'), clickedSchema, { selector }),
    async upload(pageId, selector, files) {
      const body = { selector, files: files.map(toWireFile) };
      return (await json('POST', pagePath(pageId, 'upload'), uploadedSchema, body)).uploaded;
    },
    ...capturePageApi(transport),
  };
}
