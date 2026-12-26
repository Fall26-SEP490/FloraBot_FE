import 'server-only';
import { readDirectory } from '../../shared/lib/list-pages';
import { parseLocations, type LocationsState } from './landing-data';

export async function loadLandingLocations(): Promise<LocationsState> {
  let initial: LocationsState;
  try {
    // Use the same configured upstream as /api; never forward the visitor's credentials.
    const origin = process.env.API_PROXY_TARGET;
    if (!origin) throw new Error('API_PROXY_TARGET is not configured');
    const signal = AbortSignal.timeout(8000);
    const locations = await readDirectory('/kiosk-locations', async (url) => {
      const response = await fetch(`${origin.replace(/\/$/, '')}/api${url}`, {
        cache: 'no-store',
        signal,
      });
      if (!response.ok) throw new Error('Locations unavailable');
      return response.json();
    });
    initial = { items: parseLocations(locations), error: false };
  } catch {
    initial = { items: [], error: true };
  }
  return initial;
}
