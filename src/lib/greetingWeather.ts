export type TimeOfDay = "morning" | "day" | "evening" | "night";

export type WeatherCondition = "clear" | "cloudy" | "rain" | "storm" | "fog";

export type WeatherMode = "auto" | "manual";

export interface SavedLocation {
  name: string;
  lat: number;
  lon: number;
}

export interface GreetingWeatherPrefs {
  mode: WeatherMode;
  manualWeather: WeatherCondition;
  location: SavedLocation | null;
}

export interface LiveWeather {
  condition: WeatherCondition;
  temperatureC: number;
  wmoCode: number;
  fetchedAt: number;
}

export interface CitySearchResult {
  name: string;
  admin1?: string;
  country?: string;
  lat: number;
  lon: number;
}

export const GREETING_WEATHER_SETTING_KEY = "home.greeting_weather";

export const DEFAULT_GREETING_PREFS: GreetingWeatherPrefs = {
  mode: "manual",
  manualWeather: "clear",
  location: null,
};

export const WEATHER_OPTIONS: readonly { id: WeatherCondition; label: string }[] = [
  { id: "clear", label: "Cerah" },
  { id: "cloudy", label: "Berawan" },
  { id: "rain", label: "Hujan" },
  { id: "storm", label: "Badai" },
  { id: "fog", label: "Berkabut" },
];

export function getTimeOfDay(date: Date = new Date()): TimeOfDay {
  const hour = date.getHours();
  if (hour >= 4 && hour < 11) return "morning";
  if (hour >= 11 && hour < 15) return "day";
  if (hour >= 15 && hour < 18) return "evening";
  return "night";
}

export function getGreetingText(period: TimeOfDay): string {
  switch (period) {
    case "morning":
      return "Selamat Pagi";
    case "day":
      return "Selamat Siang";
    case "evening":
      return "Selamat Sore";
    case "night":
      return "Selamat Malam";
  }
}

export function getWeatherLabel(condition: WeatherCondition): string {
  return WEATHER_OPTIONS.find((opt) => opt.id === condition)?.label ?? "Cerah";
}

/** Map Open-Meteo WMO weather interpretation codes to 5 visual scene states. */
export function mapWmoToWeather(code: number): WeatherCondition {
  if (code === 0 || code === 1) return "clear";
  if (code === 2 || code === 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if (code >= 95 && code <= 99) return "storm";
  if (
    (code >= 51 && code <= 67) ||
    (code >= 80 && code <= 82)
  ) {
    return "rain";
  }
  return "cloudy";
}

export function sanitizeGreetingPrefs(raw: unknown): GreetingWeatherPrefs {
  if (!raw || typeof raw !== "object") return DEFAULT_GREETING_PREFS;
  const obj = raw as Record<string, unknown>;
  const mode: WeatherMode = obj.mode === "auto" ? "auto" : "manual";
  const validWeathers = new Set<string>(WEATHER_OPTIONS.map((o) => o.id));
  const manualWeather: WeatherCondition =
    typeof obj.manualWeather === "string" && validWeathers.has(obj.manualWeather)
      ? (obj.manualWeather as WeatherCondition)
      : "clear";

  let location: SavedLocation | null = null;
  if (obj.location && typeof obj.location === "object") {
    const loc = obj.location as Record<string, unknown>;
    if (
      typeof loc.name === "string" &&
      loc.name.trim().length > 0 &&
      typeof loc.lat === "number" &&
      Number.isFinite(loc.lat) &&
      typeof loc.lon === "number" &&
      Number.isFinite(loc.lon)
    ) {
      location = { name: loc.name.trim(), lat: loc.lat, lon: loc.lon };
    }
  }

  return {
    mode: mode === "auto" && location ? "auto" : "manual",
    manualWeather,
    location,
  };
}

async function httpGetJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const isTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
  let response: Response;
  if (isTauri) {
    const { fetch: tauriFetch } = await import("@tauri-apps/plugin-http");
    response = await tauriFetch(url, { method: "GET", signal });
  } else {
    response = await window.fetch(url, { method: "GET", signal });
  }
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

export async function fetchCurrentWeather(
  lat: number,
  lon: number,
  signal?: AbortSignal,
): Promise<LiveWeather> {
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    current: "temperature_2m,weather_code",
    timezone: "auto",
  });
  const data = await httpGetJson<{
    current?: { temperature_2m?: number; weather_code?: number };
  }>(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, signal);

  const wmoCode = typeof data.current?.weather_code === "number" ? data.current.weather_code : 0;
  const temperatureC =
    typeof data.current?.temperature_2m === "number" ? Math.round(data.current.temperature_2m) : 0;

  return {
    condition: mapWmoToWeather(wmoCode),
    temperatureC,
    wmoCode,
    fetchedAt: Date.now(),
  };
}

export async function searchCities(
  query: string,
  signal?: AbortSignal,
): Promise<CitySearchResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const params = new URLSearchParams({
    name: trimmed,
    count: "5",
    language: "id",
    format: "json",
  });
  const data = await httpGetJson<{
    results?: {
      name: string;
      admin1?: string;
      country?: string;
      latitude: number;
      longitude: number;
    }[];
  }>(`https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`, signal);

  return (data.results ?? []).map((r) => ({
    name: r.name,
    admin1: r.admin1,
    country: r.country,
    lat: r.latitude,
    lon: r.longitude,
  }));
}

export async function reverseGeocodeName(lat: number, lon: number): Promise<string> {
  try {
    const params = new URLSearchParams({
      latitude: lat.toFixed(4),
      longitude: lon.toFixed(4),
      localityLanguage: "id",
    });
    const data = await httpGetJson<{
      city?: string;
      locality?: string;
      principalSubdivision?: string;
      countryName?: string;
    }>(`https://api.bigdatacloud.net/data/reverse-geocode-client?${params.toString()}`);
    const label = data.city || data.locality || data.principalSubdivision || data.countryName;
    if (label && label.trim().length > 0) return label.trim();
  } catch {
    // fall through to Nominatim
  }

  try {
    const params = new URLSearchParams({
      format: "jsonv2",
      lat: lat.toFixed(4),
      lon: lon.toFixed(4),
      "accept-language": "id",
    });
    const data = await httpGetJson<{
      address?: {
        city?: string;
        town?: string;
        village?: string;
        municipality?: string;
        county?: string;
        state?: string;
      };
    }>(`https://nominatim.openstreetmap.org/reverse?${params.toString()}`);
    const a = data.address;
    const label = a?.city || a?.town || a?.municipality || a?.county || a?.village || a?.state;
    if (label && label.trim().length > 0) return label.trim();
  } catch {
    // ignore
  }

  return `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
}
