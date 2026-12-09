export function getBackendUrl(): string {
  if (typeof window !== 'undefined' && window.location) {
    if (window.location.port === '3001' || window.location.port === '3002') {
      return window.location.origin;
    }
    if (window.location.port === '5174') {
      return `${window.location.protocol}//${window.location.hostname}:3002`;
    }
    return `${window.location.protocol}//${window.location.hostname}:3001`;
  }
  return 'http://localhost:3001';
}

export const BACKEND_URL = getBackendUrl();
