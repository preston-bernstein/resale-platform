const ACTION_LABELS: Readonly<Record<string, string>> = {
  sign_in: 'Sign in',
  sign_up: 'Create account',
  save_login: 'Save login',
  consent: 'Automation consent',
  token: 'Access token',
  app_credentials: 'App credentials',
  oauth_start: 'Start authorization',
  oauth: 'Authorization',
  test: 'Connection test',
  bridge_save: 'Save webhook bridge',
  bridge_remove: 'Remove webhook bridge',
  bridge_test: 'Ping webhook bridge',
};

export const actionLabel = (action: string) => ACTION_LABELS[action] ?? action;
