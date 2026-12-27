const isBrowser = typeof window !== 'undefined';
const isLocalhost = isBrowser && (window.location?.hostname === 'localhost' || window.location?.hostname === '127.0.0.1');
const runtimeApiUrl = isBrowser ? (window as any).__CUADREENV_API_URL__ : undefined;

const resolvedOrigin = runtimeApiUrl
  ? String(runtimeApiUrl).replace(/\/+$/, '')
  : (isLocalhost ? 'http://localhost:8080' : (isBrowser ? window.location.origin : ''));

export const environment = {
  production: false,
  API_BASE_URL: resolvedOrigin,
  apiUrl: `${resolvedOrigin}/v1`,
};
