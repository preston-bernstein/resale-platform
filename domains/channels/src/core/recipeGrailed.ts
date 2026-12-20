import { type AutomationRecipe, UNVERIFIED_NOTE } from './automationRecipeTypes.js';

const EDIT = 'https://www.grailed.com/listings/{{listingId}}/edit';

export const GRAILED_RECIPE: AutomationRecipe = {
  channel: 'grailed',
  verification: { status: 'unverified', note: UNVERIFIED_NOTE },
  origin: 'https://www.grailed.com',
  botWallMarkers: [
    'access denied',
    'you have been blocked',
    'checking if the site connection is secure',
  ],
  challengeMarkers: ['two-factor', 'security code', 'verify you are human'],
  loggedInMarkers: ['my grails', 'my listings'],
  listingIdPattern: '/listings/([^/?#]+)',
  listingUrl: 'https://www.grailed.com/listings/{{listingId}}',
  pacing: { windowHours: 24, cap: 20 },
  probe: [
    { id: 'home', action: 'navigate', url: 'https://www.grailed.com/' },
    { id: 'sell-page', action: 'navigate', url: 'https://www.grailed.com/sell/new' },
  ],
  login: [
    { id: 'open-login', action: 'navigate', url: 'https://www.grailed.com/users/sign_in' },
    {
      id: 'user-email',
      action: 'fill',
      selector: '#user_email',
      value: '{{username}}',
      sensitive: true,
    },
    {
      id: 'user-password',
      action: 'fill',
      selector: '#user_password',
      value: '{{password}}',
      sensitive: true,
    },
    { id: 'sign-in', action: 'click', selector: 'button:has-text("Log In")', submit: true },
    { id: 'settle', action: 'wait', waitMs: 4000 },
  ],
  operations: {
    create: [
      { id: 'open-sell', action: 'navigate', url: 'https://www.grailed.com/sell/new' },
      { id: 'photos', action: 'upload', selector: 'input[type="file"]' },
      { id: 'title', action: 'fill', selector: 'input[name="title"]', value: '{{title}}' },
      {
        id: 'description',
        action: 'fill',
        selector: 'textarea[name="description"]',
        value: '{{description}}',
      },
      { id: 'price', action: 'fill', selector: 'input[name="price"]', value: '{{price}}' },
      { id: 'settle', action: 'wait', waitMs: 2500 },
      { id: 'publish', action: 'click', selector: 'button:has-text("Publish")', submit: true },
    ],
    update_price: [
      { id: 'open-edit', action: 'navigate', url: EDIT },
      { id: 'price', action: 'fill', selector: 'input[name="price"]', value: '{{price}}' },
      { id: 'save', action: 'click', selector: 'button:has-text("Save Changes")', submit: true },
    ],
    update_details: [
      { id: 'open-edit', action: 'navigate', url: EDIT },
      { id: 'title', action: 'fill', selector: 'input[name="title"]', value: '{{title}}' },
      {
        id: 'description',
        action: 'fill',
        selector: 'textarea[name="description"]',
        value: '{{description}}',
      },
      { id: 'save', action: 'click', selector: 'button:has-text("Save Changes")', submit: true },
    ],
    delist: [
      { id: 'open-edit', action: 'navigate', url: EDIT },
      { id: 'remove', action: 'click', selector: 'button:has-text("Delete Listing")' },
      { id: 'confirm', action: 'click', selector: 'button:has-text("Confirm")', submit: true },
    ],
  },
  remoteState: { soldMarkers: ['sold'], endedMarkers: ['listing not found', 'has been deleted'] },
};
