import { openPlaceReport } from './places';
import { adaptPlaceReport } from './placeAdapter.mjs';

export async function fetchNeighborhoodReport(id, { signal, onProgress, forceRefresh = false } = {}) {
  const { data } = await openPlaceReport(id, signal, undefined, onProgress, { forceRefresh });
  return adaptPlaceReport(data);
}
