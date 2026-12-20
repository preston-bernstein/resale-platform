import { type AutomationRecipe, UNVERIFIED_NOTE } from './automationRecipeTypes.js';

const EDIT = 'https://www.depop.com/products/edit/{{listingId}}/';

export const DEPOP_RECIPE: AutomationRecipe = {
  channel: 'depop',
  verification: { status: 'unverified', note: UNVERIFIED_NOTE },
  origin: 'https://www.depop.com',
  botWallMarkers: ['access denied', 'attention required', 'just a moment'],
  challengeMarkers: ['verify it is you', 'confirm your identity', 'verify you are human'],
  loggedInMarkers: ['your shop', 'my selling'],
  listingIdPattern: '/products/([^/?#]+)',
  listingUrl: 'https://www.depop.com/products/{{listingId}}/',
  pacing: { windowHours: 24, cap: 20 },
  probe: [
    { id: 'home', action: 'navigate', url: 'https://www.depop.com/' },
    { id: 'sell-page', action: 'navigate', url: 'https://www.depop.com/products/create/' },
  ],
  login: [
    { id: 'open-login', action: 'navigate', url: 'https://www.depop.com/login/' },
    {
      id: 'username',
      action: 'fill',
      selector: '#username',
      value: '{{username}}',
      sensitive: true,
    },
    {
      id: 'password',
      action: 'fill',
      selector: '#password',
      value: '{{password}}',
      sensitive: true,
    },
    { id: 'continue', action: 'click', selector: 'button[type="submit"]', submit: true },
    { id: 'settle', action: 'wait', waitMs: 4000 },
  ],
  operations: {
    create: [
      { id: 'open-sell', action: 'navigate', url: 'https://www.depop.com/products/create/' },
      { id: 'photos', action: 'upload', selector: 'input[type="file"][accept*="image"]' },
      {
        id: 'description',
        action: 'fill',
        selector: 'textarea[name="description"]',
        value: '{{title}} - {{description}}',
      },
      { id: 'price', action: 'fill', selector: 'input[name="price"]', value: '{{price}}' },
      { id: 'settle', action: 'wait', waitMs: 2000 },
      { id: 'post', action: 'click', selector: 'button:has-text("Post")', submit: true },
    ],
    update_price: [
      { id: 'open-edit', action: 'navigate', url: EDIT },
      { id: 'price', action: 'fill', selector: 'input[name="price"]', value: '{{price}}' },
      { id: 'save', action: 'click', selector: 'button:has-text("Save")', submit: true },
    ],
    update_details: [
      { id: 'open-edit', action: 'navigate', url: EDIT },
      {
        id: 'description',
        action: 'fill',
        selector: 'textarea[name="description"]',
        value: '{{title}} - {{description}}',
      },
      { id: 'save', action: 'click', selector: 'button:has-text("Save")', submit: true },
    ],
    delist: [
      { id: 'open-edit', action: 'navigate', url: EDIT },
      { id: 'delete', action: 'click', selector: 'button:has-text("Delete item")' },
      { id: 'confirm', action: 'click', selector: 'button:has-text("Yes, delete")', submit: true },
    ],
  },
  remoteState: { soldMarkers: ['sold'], endedMarkers: ['product not found', 'page not found'] },
};
