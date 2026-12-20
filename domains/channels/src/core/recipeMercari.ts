import { type AutomationRecipe, UNVERIFIED_NOTE } from './automationRecipeTypes.js';

const EDIT = 'https://www.mercari.com/sell/edit/{{listingId}}/';

export const MERCARI_RECIPE: AutomationRecipe = {
  channel: 'mercari',
  verification: { status: 'unverified', note: UNVERIFIED_NOTE },
  origin: 'https://www.mercari.com',
  botWallMarkers: ['access denied', 'request blocked', 'checking your browser'],
  challengeMarkers: ['security check', 'verify you are human', 'enter the code'],
  loggedInMarkers: ['my page', 'sell an item'],
  listingIdPattern: '/item/([^/?#]+)',
  listingUrl: 'https://www.mercari.com/us/item/{{listingId}}/',
  pacing: { windowHours: 24, cap: 30 },
  probe: [
    { id: 'home', action: 'navigate', url: 'https://www.mercari.com/' },
    { id: 'sell-page', action: 'navigate', url: 'https://www.mercari.com/sell/' },
  ],
  login: [
    { id: 'open-login', action: 'navigate', url: 'https://www.mercari.com/login/' },
    {
      id: 'email',
      action: 'fill',
      selector: 'input[name="email"]',
      value: '{{username}}',
      sensitive: true,
    },
    {
      id: 'password',
      action: 'fill',
      selector: 'input[name="password"]',
      value: '{{password}}',
      sensitive: true,
    },
    { id: 'log-in', action: 'click', selector: '[data-testid="LoginButton"]', submit: true },
    { id: 'settle', action: 'wait', waitMs: 4000 },
  ],
  operations: {
    create: [
      { id: 'open-sell', action: 'navigate', url: 'https://www.mercari.com/sell/' },
      { id: 'photos', action: 'upload', selector: 'input[data-testid="PhotoInput"]' },
      { id: 'title', action: 'fill', selector: '[data-testid="Title"]', value: '{{title}}' },
      {
        id: 'description',
        action: 'fill',
        selector: '[data-testid="Description"]',
        value: '{{description}}',
      },
      { id: 'price', action: 'fill', selector: '[data-testid="Price"]', value: '{{price}}' },
      { id: 'settle', action: 'wait', waitMs: 3000 },
      { id: 'list', action: 'click', selector: '[data-testid="ListButton"]', submit: true },
    ],
    update_price: [
      { id: 'open-edit', action: 'navigate', url: EDIT },
      { id: 'price', action: 'fill', selector: '[data-testid="Price"]', value: '{{price}}' },
      { id: 'save', action: 'click', selector: '[data-testid="SaveButton"]', submit: true },
    ],
    update_details: [
      { id: 'open-edit', action: 'navigate', url: EDIT },
      { id: 'title', action: 'fill', selector: '[data-testid="Title"]', value: '{{title}}' },
      {
        id: 'description',
        action: 'fill',
        selector: '[data-testid="Description"]',
        value: '{{description}}',
      },
      { id: 'save', action: 'click', selector: '[data-testid="SaveButton"]', submit: true },
    ],
    pause: [
      { id: 'open-edit', action: 'navigate', url: EDIT },
      {
        id: 'deactivate',
        action: 'click',
        selector: '[data-testid="DeactivateButton"]',
        submit: true,
      },
    ],
    resume: [
      { id: 'open-edit', action: 'navigate', url: EDIT },
      { id: 'activate', action: 'click', selector: '[data-testid="ActivateButton"]', submit: true },
    ],
    delist: [
      { id: 'open-edit', action: 'navigate', url: EDIT },
      { id: 'delete', action: 'click', selector: '[data-testid="DeleteButton"]' },
      { id: 'confirm', action: 'click', selector: '[data-testid="ConfirmDelete"]', submit: true },
    ],
  },
  remoteState: {
    soldMarkers: ['sold'],
    endedMarkers: ['item not found', 'this item is no longer available'],
  },
};
