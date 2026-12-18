export interface HealthResponse {
  status: 'ok' | 'degraded';
  message: string;
  database: 'Connected' | 'Disconnected';
  socket: string;
  timestamp: string;
}

const configuredApiUrl = import.meta.env.VITE_API_URL?.trim().replace(/\/+$/, '');
const fallbackApiUrl = import.meta.env.PROD
  ? typeof window !== 'undefined'
    ? window.location.origin
    : ''
  : 'http://localhost:5000';

const API_BASE_URL = configuredApiUrl || fallbackApiUrl;

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

/**
 * Fetch backend API and MongoDB health status from `/api/health`.
 */
export async function fetchHealthStatus(): Promise<HealthResponse> {
  const response = await fetch(`${API_BASE_URL}/api/health`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
  });

  const data = (await response.json()) as HealthResponse;

  if (!response.ok && !data?.status) {
    throw new Error(`Health check failed with status ${response.status}`);
  }

  return data;
}
