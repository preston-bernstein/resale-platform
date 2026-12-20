import { type AutomationRecipe, UNVERIFIED_NOTE } from './automationRecipeTypes.js';

const EDIT = 'https://poshmark.com/edit-listing/{{listingId}}';

export const POSHMARK_RECIPE: AutomationRecipe = {
  channel: 'poshmark',
  verification: { status: 'unverified', note: UNVERIFIED_NOTE },
  origin: 'https://poshmark.com',
  botWallMarkers: ['access denied', 'pardon our interruption', 'unusual activity'],
  challengeMarkers: ['verify you are human', 'are you a robot', 'verification code'],
  loggedInMarkers: ['my closet', 'my likes'],
  listingIdPattern: '/listing/([^/?#]+)',
  listingUrl: 'https://poshmark.com/listing/{{listingId}}',
  pacing: { windowHours: 24, cap: 40 },
  probe: [
    { id: 'home', action: 'navigate', url: 'https://poshmark.com/' },
    { id: 'sell-page', action: 'navigate', url: 'https://poshmark.com/create-listing' },
  ],
  login: [
    { id: 'open-login', action: 'navigate', url: 'https://poshmark.com/login' },
    {
      id: 'user',
      action: 'fill',
      selector: 'input[name="login_form[username_email]"]',
      value: '{{username}}',
      sensitive: true,
    },
    {
      id: 'pass',
      action: 'fill',
      selector: 'input[name="login_form[password]"]',
      value: '{{password}}',
      sensitive: true,
    },
    { id: 'sign-in', action: 'click', selector: 'button[type="submit"]', submit: true },
    { id: 'settle', action: 'wait', waitMs: 4000 },
  ],
  operations: {
    create: [
      { id: 'open-sell', action: 'navigate', url: 'https://poshmark.com/create-listing' },
      { id: 'photos', action: 'upload', selector: 'input[type="file"]' },
      { id: 'title', action: 'fill', selector: 'input[data-vv-name="title"]', value: '{{title}}' },
      {
        id: 'description',
        action: 'fill',
        selector: 'textarea[data-vv-name="description"]',
        value: '{{description}}',
      },
      {
        id: 'price',
        action: 'fill',
        selector: 'input[data-vv-name="originalPrice"]',
        value: '{{price}}',
      },
      { id: 'pause-before-publish', action: 'wait', waitMs: 2500 },
      {
        id: 'publish',
        action: 'click',
        selector: 'button:has-text("List this item")',
        submit: true,
      },
    ],
    update_price: [
      { id: 'open-edit', action: 'navigate', url: EDIT },
      {
        id: 'price',
        action: 'fill',
        selector: 'input[data-vv-name="listingPrice"]',
        value: '{{price}}',
      },
      { id: 'save', action: 'click', selector: 'button:has-text("Update")', submit: true },
    ],
    update_details: [
      { id: 'open-edit', action: 'navigate', url: EDIT },
      { id: 'title', action: 'fill', selector: 'input[data-vv-name="title"]', value: '{{title}}' },
      {
        id: 'description',
        action: 'fill',
        selector: 'textarea[data-vv-name="description"]',
        value: '{{description}}',
      },
      { id: 'save', action: 'click', selector: 'button:has-text("Update")', submit: true },
    ],
    pause: [
      { id: 'open-edit', action: 'navigate', url: EDIT },
      {
        id: 'not-for-sale',
        action: 'click',
        selector: 'button:has-text("Not For Sale")',
        submit: true,
      },
    ],
    resume: [
      { id: 'open-edit', action: 'navigate', url: EDIT },
      { id: 'for-sale', action: 'click', selector: 'button:has-text("Available")', submit: true },
    ],
    delist: [
      { id: 'open-edit', action: 'navigate', url: EDIT },
      { id: 'delete', action: 'click', selector: 'button:has-text("Delete Listing")' },
      {
        id: 'confirm-delete',
        action: 'click',
        selector: 'button:has-text("Yes, Delete")',
        submit: true,
      },
    ],
  },
  remoteState: {
    soldMarkers: ['sold out', 'sold'],
    endedMarkers: ['listing not found', 'no longer available'],
  },
};
