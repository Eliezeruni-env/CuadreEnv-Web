const isBrowser = typeof window !== 'undefined';
const runtimeApiUrl = isBrowser ? (window as any).__CUADREENV_API_URL__ : undefined;
const resolvedOrigin = runtimeApiUrl
  ? String(runtimeApiUrl).replace(/\/+$/, '')
  : (isBrowser ? window.location.origin : '');

export const environment = {
  production: true,
  API_BASE_URL: resolvedOrigin,
  apiUrl: `${resolvedOrigin}/v1`,
};
