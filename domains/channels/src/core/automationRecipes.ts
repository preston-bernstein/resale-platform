import {
  type AutomatedChannel,
  type AutomationRecipe,
  UNVERIFIED_NOTE,
} from './automationRecipeTypes.js';
import { DEPOP_RECIPE } from './recipeDepop.js';
import { GRAILED_RECIPE } from './recipeGrailed.js';
import { MERCARI_RECIPE } from './recipeMercari.js';
import { POSHMARK_RECIPE } from './recipePoshmark.js';

const CREATE = 'https://www.facebook.com/marketplace/create/item';
const ITEM = 'https://www.facebook.com/marketplace/item/{{listingId}}/';

const FACEBOOK_MARKETPLACE_RECIPE: AutomationRecipe = {
  channel: 'fb_marketplace',
  verification: { status: 'unverified', note: UNVERIFIED_NOTE },
  origin: 'https://www.facebook.com',
  botWallMarkers: [
    'temporarily blocked',
    'you can’t use this feature right now',
    'we limit how often you can post',
    'content isn’t available right now',
  ],
  challengeMarkers: [
    'security check',
    'confirm your identity',
    'enter the security code',
    'verify you are human',
  ],
  loggedInMarkers: ['marketplace', 'your listings', 'create listing'],
  listingIdPattern: '/marketplace/item/([0-9]+)',
  listingUrl: ITEM,
  // WHY: Marketplace bans compound quickly; keep the listing and inbox actions conservative.
  pacing: { windowHours: 24, cap: 10 },
  probe: [
    { id: 'home', action: 'navigate', url: 'https://www.facebook.com/marketplace/' },
    { id: 'create-page', action: 'navigate', url: CREATE },
  ],
  login: [
    {
      id: 'open-login',
      action: 'navigate',
      url: 'https://www.facebook.com/login.php?next=https%3A%2F%2Fwww.facebook.com%2Fmarketplace%2F',
    },
    { id: 'email', action: 'fill', selector: '#email', value: '{{username}}', sensitive: true },
    { id: 'password', action: 'fill', selector: '#pass', value: '{{password}}', sensitive: true },
    { id: 'log-in', action: 'click', selector: 'button[name="login"]', submit: true },
    { id: 'settle', action: 'wait', waitMs: 5000 },
  ],
  operations: {
    create: [
      { id: 'open-sell', action: 'navigate', url: CREATE },
      { id: 'photos', action: 'upload', selector: 'input[type="file"]' },
      // WHY: optional because Meta AI listing drafts are not shown in every account or locale.
      {
        id: 'meta-ai-listing-draft',
        action: 'click',
        selector: 'div[role="button"]:has-text("Create listing details")',
        optional: true,
      },
      { id: 'wait-for-meta-ai', action: 'wait', waitMs: 7000, optional: true },
      { id: 'title', action: 'fill', selector: '[aria-label="Title"]', value: '{{title}}' },
      { id: 'price', action: 'fill', selector: '[aria-label="Price"]', value: '{{price}}' },
      {
        id: 'description',
        action: 'fill',
        selector: '[aria-label="Description"]',
        value: '{{description}}',
      },
      { id: 'settle', action: 'wait', waitMs: 2500 },
      { id: 'publish', action: 'click', selector: '[aria-label="Publish"]', submit: true },
    ],
    update_price: [
      { id: 'open-edit', action: 'navigate', url: ITEM },
      { id: 'edit', action: 'click', selector: 'div[role="button"]:has-text("Edit listing")' },
      { id: 'price', action: 'fill', selector: '[aria-label="Price"]', value: '{{price}}' },
      {
        id: 'save',
        action: 'click',
        selector: 'div[role="button"]:has-text("Save")',
        submit: true,
      },
    ],
    update_details: [
      { id: 'open-edit', action: 'navigate', url: ITEM },
      { id: 'edit', action: 'click', selector: 'div[role="button"]:has-text("Edit listing")' },
      { id: 'title', action: 'fill', selector: '[aria-label="Title"]', value: '{{title}}' },
      {
        id: 'description',
        action: 'fill',
        selector: '[aria-label="Description"]',
        value: '{{description}}',
      },
      {
        id: 'save',
        action: 'click',
        selector: 'div[role="button"]:has-text("Save")',
        submit: true,
      },
    ],
    pause: [
      { id: 'open-listing', action: 'navigate', url: ITEM },
      {
        id: 'mark-pending',
        action: 'click',
        selector: 'div[role="button"]:has-text("Mark as pending")',
        submit: true,
      },
    ],
    resume: [
      { id: 'open-listing', action: 'navigate', url: ITEM },
      {
        id: 'mark-available',
        action: 'click',
        selector: 'div[role="button"]:has-text("Mark as available")',
        submit: true,
      },
    ],
    delist: [
      { id: 'open-listing', action: 'navigate', url: ITEM },
      { id: 'delete', action: 'click', selector: 'div[role="button"]:has-text("Delete listing")' },
      {
        id: 'confirm',
        action: 'click',
        selector: 'div[role="button"]:has-text("Delete")',
        submit: true,
      },
    ],
  },
  remoteState: {
    soldMarkers: ['sold'],
    endedMarkers: [
      'this listing isn’t available',
      'this listing is no longer available',
      'content not found',
    ],
  },
};

export const AUTOMATION_RECIPES: Readonly<Record<AutomatedChannel, AutomationRecipe>> = {
  poshmark: POSHMARK_RECIPE,
  mercari: MERCARI_RECIPE,
  depop: DEPOP_RECIPE,
  grailed: GRAILED_RECIPE,
  fb_marketplace: FACEBOOK_MARKETPLACE_RECIPE,
};

export function isAutomatedChannel(channel: string): channel is AutomatedChannel {
  return Object.hasOwn(AUTOMATION_RECIPES, channel);
}
