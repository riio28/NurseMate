import type { HospitalFacility } from '../src/types/nursemate.ts';

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

export async function geocodeLocation(query: string): Promise<{ lat: number; lon: number; label: string } | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'NurseMateCareApp/1.0',
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(7000),
  });
  if (!res.ok) {
    throw new Error(`Geocoding service returned ${res.status}`);
  }
  const items = (await res.json()) as Array<{ lat: string; lon: string; display_name: string }>;
  if (!items || items.length === 0) return null;
  return {
    lat: Number(items[0].lat),
    lon: Number(items[0].lon),
    label: items[0].display_name,
  };
}

interface OverpassElement {
  id: number;
  type: string;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

export async function searchNearbyFacilities(params: {
  lat: number;
  lon: number;
  radiusMeters: number;
  filter?: string;
  query?: string;
}): Promise<HospitalFacility[]> {
  const { lat, lon, radiusMeters, filter = 'all', query = '' } = params;
  const clampedRadius = Math.min(Math.max(radiusMeters, 1000), 25000);

  let amenityClause = '["amenity"~"hospital|clinic|doctors|pharmacy"]';
  if (filter === 'hospital') amenityClause = '["amenity"="hospital"]';
  else if (filter === 'clinic') amenityClause = '["amenity"~"clinic|doctors"]';
  else if (filter === 'pharmacy') amenityClause = '["amenity"="pharmacy"]';
  else if (filter === 'emergency') amenityClause = '["amenity"="hospital"]["emergency"="yes"]';

  const overpassQuery = `[out:json][timeout:12];(node${amenityClause}(around:${clampedRadius},${lat},${lon});way${amenityClause}(around:${clampedRadius},${lat},${lon}););out center 45;`;

  let elements: OverpassElement[] = [];
  let lastError: unknown = null;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
          'User-Agent': 'NurseMateCareApp/1.0',
        },
        body: `data=${encodeURIComponent(overpassQuery)}`,
        signal: AbortSignal.timeout(9500),
      });
      if (!response.ok) {
        lastError = new Error(`Overpass status ${response.status}`);
        continue;
      }
      const data = (await response.json()) as { elements?: OverpassElement[] };
      elements = data.elements ?? [];
      lastError = null;
      break;
    } catch (err) {
      lastError = err;
    }
  }

  if (lastError && elements.length === 0) {
    throw new Error('Unable to reach OpenStreetMap Overpass directory right now.');
  }

  const normalizedQuery = query.trim().toLowerCase();

  const mapped: HospitalFacility[] = elements
    .map((el): HospitalFacility | null => {
      const tags = el.tags ?? {};
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      if (typeof elLat !== 'number' || typeof elLon !== 'number') return null;

      const name = tags.name || tags['name:en'] || '';
      if (!name) return null;

      const isEmergency = tags.emergency === 'yes';
      let category: HospitalFacility['category'] = 'clinic';
      if (tags.amenity === 'pharmacy') category = 'pharmacy';
      else if (tags.amenity === 'hospital' && isEmergency) category = 'emergency';
      else if (tags.amenity === 'hospital') category = 'hospital';

      const addressParts = [
        tags['addr:housenumber'],
        tags['addr:street'],
        tags['addr:suburb'] || tags['addr:neighbourhood'],
        tags['addr:city'],
      ].filter(Boolean);

      return {
        id: `${el.type}-${el.id}`,
        name,
        category,
        lat: elLat,
        lon: elLon,
        address: addressParts.length > 0 ? addressParts.join(', ') : tags['addr:full'] || 'Address listed on OpenStreetMap',
        phone: tags.phone || tags['contact:phone'] || '',
        website: tags.website || tags['contact:website'] || '',
        openingHours: tags.opening_hours || (isEmergency ? '24/7 Emergency' : 'Hours not listed'),
        emergency: isEmergency,
        distanceKm: haversineKm(lat, lon, elLat, elLon),
      };
    })
    .filter((item): item is HospitalFacility => item !== null)
    .filter((item) => {
      if (!normalizedQuery) return true;
      return (
        item.name.toLowerCase().includes(normalizedQuery) ||
        item.address.toLowerCase().includes(normalizedQuery)
      );
    })
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 35);

  return mapped;
}
