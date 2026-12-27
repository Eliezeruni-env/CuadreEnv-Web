const isBrowser = typeof window !== 'undefined';
const runtimeApiUrl = isBrowser ? (window as any).__CUADREENV_API_URL__ : undefined;

const resolvedOrigin = runtimeApiUrl
  ? String(runtimeApiUrl).replace(/\/+$/, '')
  : 'http://localhost:8080';

export const environment = {
  production: false,
  API_BASE_URL: resolvedOrigin,
  apiUrl: `${resolvedOrigin}/v1`,
};
