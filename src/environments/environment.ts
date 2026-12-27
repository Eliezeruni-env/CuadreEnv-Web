const isBrowser = typeof window !== 'undefined';
const isLocalhost = isBrowser && (window.location?.hostname === 'localhost' || window.location?.hostname === '127.0.0.1');
const runtimeApiUrl = isBrowser
  ? ((window as any).__CUADREENV_API_URL__ ||
     document.querySelector('meta[name="cuadreenv-api-url"]')?.getAttribute('content'))
  : undefined;

const resolvedOrigin = runtimeApiUrl
  ? String(runtimeApiUrl).replace(/\/+$/, '')
  : (isLocalhost ? 'http://localhost:8080' : 'https://cuadreenv-api-86ef5ddf9650.herokuapp.com');

export const environment = {
  production: !isLocalhost,
  API_BASE_URL: resolvedOrigin,
  apiUrl: `${resolvedOrigin}/v1`,
};
