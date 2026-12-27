import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { id as idLocale } from "date-fns/locale";
import {
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  LocateFixed,
  MapPin,
  RefreshCw,
  Search,
  Sun,
  type LucideIcon,
} from "lucide-react";
import { qk } from "../../app/queryClient";
import { Button } from "../../components/ui/Button";
import { Popover, PopoverContent, PopoverTrigger } from "../../components/ui/Popover";
import { getJson, setJson } from "../../db/repos/settingsRepo";
import { cn } from "../../lib/cn";
import {
  DEFAULT_GREETING_PREFS,
  GREETING_WEATHER_SETTING_KEY,
  WEATHER_OPTIONS,
  fetchCurrentWeather,
  getGreetingText,
  getTimeOfDay,
  getWeatherLabel,
  reverseGeocodeName,
  sanitizeGreetingPrefs,
  searchCities,
  type CitySearchResult,
  type GreetingWeatherPrefs,
  type SavedLocation,
  type WeatherCondition,
} from "../../lib/greetingWeather";
import { GreetingScene } from "./GreetingScene";

const USER_DISPLAY_NAME = "Bayu!";

const WEATHER_ICONS: Record<WeatherCondition, LucideIcon> = {
  clear: Sun,
  cloudy: Cloud,
  rain: CloudRain,
  storm: CloudLightning,
  fog: CloudFog,
};

function useNow(): Date {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  return now;
}

export function GreetingCard() {
  const queryClient = useQueryClient();
  const now = useNow();
  const timeOfDay = getTimeOfDay(now);
  const [open, setOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);
  const [cityQuery, setCityQuery] = useState("");
  const [cityResults, setCityResults] = useState<CitySearchResult[]>([]);
  const [searchingCity, setSearchingCity] = useState(false);

  const { data: prefs = DEFAULT_GREETING_PREFS } = useQuery({
    queryKey: qk.setting(GREETING_WEATHER_SETTING_KEY),
    queryFn: async () => {
      const raw = await getJson<unknown>(GREETING_WEATHER_SETTING_KEY, DEFAULT_GREETING_PREFS);
      return sanitizeGreetingPrefs(raw);
    },
  });

  const savePrefs = useMutation({
    mutationFn: async (next: GreetingWeatherPrefs) => {
      await setJson(GREETING_WEATHER_SETTING_KEY, next);
      return next;
    },
    onSuccess: (next) => {
      queryClient.setQueryData(qk.setting(GREETING_WEATHER_SETTING_KEY), next);
    },
  });

  const location = prefs.location;
  const isAuto = prefs.mode === "auto" && location !== null;

  const weatherQuery = useQuery({
    queryKey: ["home", "greeting-weather", location?.lat, location?.lon],
    queryFn: ({ signal }) => fetchCurrentWeather(location!.lat, location!.lon, signal),
    enabled: isAuto,
    staleTime: 15 * 60 * 1000,
    retry: 1,
  });

  const activeWeather: WeatherCondition =
    isAuto && weatherQuery.data ? weatherQuery.data.condition : prefs.manualWeather;


  const WeatherIcon = WEATHER_ICONS[activeWeather];
  const greeting = getGreetingText(timeOfDay);
  const weatherLabel = getWeatherLabel(activeWeather);
  const temperature = isAuto && weatherQuery.data ? `${weatherQuery.data.temperatureC}°C` : null;
  const shortDate = format(now, "EEE, d MMM", { locale: idLocale });
  const clockH = format(now, "HH");
  const clockM = format(now, "mm");
  const clockS = format(now, "ss");

  function applyLocation(loc: SavedLocation): void {
    setLocateError(null);
    setCityResults([]);
    setCityQuery("");
    savePrefs.mutate({
      ...prefs,
      mode: "auto",
      location: loc,
    });
  }

  function handleSelectManual(condition: WeatherCondition): void {
    setLocateError(null);
    savePrefs.mutate({
      ...prefs,
      mode: "manual",
      manualWeather: condition,
    });
  }

  function handleSelectAuto(): void {
    if (!location) return;
    setLocateError(null);
    savePrefs.mutate({
      ...prefs,
      mode: "auto",
    });
  }

  function handleLocateDevice(): void {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setLocateError("Geolokasi tidak tersedia di perangkat ini. Cari kota di bawah.");
      return;
    }
    setLocating(true);
    setLocateError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = pos.coords.latitude;
          const lon = pos.coords.longitude;
          const name = await reverseGeocodeName(lat, lon);
          applyLocation({ name, lat, lon });
        } finally {
          setLocating(false);
        }
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocateError("Izin lokasi ditolak. Cari nama kota secara manual di bawah.");
        } else {
          setLocateError("Gagal mendeteksi lokasi. Coba lagi atau cari nama kota.");
        }
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  }

  async function handleCitySearch(e: FormEvent): Promise<void> {
    e.preventDefault();
    const trimmed = cityQuery.trim();
    if (trimmed.length < 2) {
      setLocateError("Ketik minimal 2 huruf nama kota.");
      return;
    }
    setSearchingCity(true);
    setLocateError(null);
    try {
      const results = await searchCities(trimmed);
      setCityResults(results);
      if (results.length === 0) {
        setLocateError("Kota tidak ditemukan. Coba kata kunci lain.");
      }
    } catch {
      setLocateError("Gagal mencari kota. Periksa koneksi internet.");
    } finally {
      setSearchingCity(false);
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          data-time={timeOfDay}
          aria-label={`${greeting}, cuaca ${weatherLabel}. Klik untuk atur lokasi dan cuaca.`}
          className={cn(
            "group pressable relative flex h-[128px] w-full shrink-0 flex-row justify-between gap-2 overflow-hidden rounded-[var(--radius-card)] border border-sand p-3.5 text-left shadow-[var(--shadow-card)] transition-shadow hover:border-sage-strong",
            "greeting-paper text-forest",
          )}
        >
          <GreetingScene timeOfDay={timeOfDay} weather={activeWeather} />
          <svg aria-hidden="true" className="botanical absolute bottom-0 right-7 h-28 opacity-10" viewBox="0 0 105 110" fill="none" stroke="currentColor" strokeWidth="1.4">
            <path d="M90 112 Q37 76 43 12 M69 94 Q39 87 17 56 M53 70 Q70 62 79 33"/>
            {[ [43,32,-18], [46,54,-58], [57,67,62], [36,78,-78], [65,91,32], [78,42,16] ].map(([x,y,a],i) =>
              <path key={i} transform={`translate(${x} ${y}) rotate(${a})`} fill="currentColor" d="M0 0 Q-16 -14 0 -30 Q12 -14 0 0Z"/>)}
            {now.getMonth() >= 9 || now.getMonth() < 3 ? <g fill="currentColor"><circle cx="77" cy="52" r="5"/><circle cx="87" cy="49" r="4"/><circle cx="85" cy="60" r="4"/></g> : <path d="M48 59 Q9 56 15 25 Q40 32 48 59Z"/>}
          </svg>

          <div className="relative z-10 flex min-w-0 flex-1 flex-col justify-between">
            <div className="flex flex-col">
              <span className="font-display text-sm leading-tight font-semibold opacity-90">
                {greeting}
              </span>
              <h2 className="font-display text-xl leading-tight font-bold tracking-[-0.02em]">
                {USER_DISPLAY_NAME}
              </h2>
            </div>

            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex items-center gap-1.5 text-sm font-semibold">
                <WeatherIcon size={15} aria-hidden className="shrink-0" />
                <span>{weatherLabel}</span>
                {temperature && (
                  <span className="tabular-nums opacity-90">{temperature}</span>
                )}
              </div>
              <div
                className={cn(
                  "flex items-center gap-1 truncate text-xs",
                  "text-forest/90",
                )}
              >
                <MapPin size={11} aria-hidden className="shrink-0" />
                <span className="truncate">
                  {location ? location.name : "Deteksi lokasi"}
                </span>
              </div>
            </div>
          </div>

          <div className="relative z-10 flex shrink-0 flex-col items-end justify-start text-right leading-none tabular-nums">
            <span
              className={cn(
                "mb-1.5 text-xs font-medium",
                "text-forest/90",
              )}
            >
              {shortDate}
            </span>
            <span className="font-display text-[26px] leading-none font-bold tracking-[-0.03em]">
              {clockH}
            </span>
            <span className="mt-0.5 font-display text-[26px] leading-none font-bold tracking-[-0.03em]">
              {clockM}
            </span>
            <span className="mt-1 font-sans text-xs leading-none font-light opacity-80">
              {clockS}
            </span>
          </div>
        </button>
      </PopoverTrigger>

      <PopoverContent align="end" sideOffset={8} className="w-[300px] p-3.5">
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-semibold text-forest">
              Lokasi & Cuaca
            </h3>
            {isAuto && (
              <button
                type="button"
                onClick={() => void weatherQuery.refetch()}
                disabled={weatherQuery.isFetching}
                aria-label="Segarkan cuaca"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-forest-muted transition-colors hover:bg-sand hover:text-forest disabled:opacity-50"
              >
                <RefreshCw
                  size={13}
                  className={cn(weatherQuery.isFetching && "animate-spin")}
                  aria-hidden
                />
              </button>
            )}
          </div>

          {/* Locate & city search */}
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              variant="soft"
              onClick={handleLocateDevice}
              disabled={locating}
              className="w-full justify-center gap-1.5"
            >
              <LocateFixed size={14} aria-hidden />
              <span>{locating ? "Mendeteksi lokasi..." : "Deteksi lokasi saat ini"}</span>
            </Button>

            <form onSubmit={(e) => void handleCitySearch(e)} className="flex gap-1.5">
              <label className="sr-only" htmlFor="greeting-city-input">
                Cari kota
              </label>
              <input
                id="greeting-city-input"
                type="text"
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder="Cari kota (mis. Bandung)..."
                className="min-w-0 flex-1 rounded-[var(--radius-control)] border border-[var(--color-control-border)]/70 bg-cream px-2.5 py-1.5 text-sm text-forest placeholder:text-forest-muted focus:border-forest"
              />
              <Button
                type="submit"
                variant="ghost"
                disabled={searchingCity}
                aria-label="Cari kota"
                className="shrink-0 border border-sand px-2.5"
              >
                <Search size={14} aria-hidden />
              </Button>
            </form>

            {cityResults.length > 0 && (
              <ul className="flex max-h-36 flex-col gap-1 overflow-y-auto rounded-[var(--radius-control)] border border-sand bg-sand/30 p-1">
                {cityResults.map((city) => {
                  const sub = [city.admin1, city.country].filter(Boolean).join(", ");
                  return (
                    <li key={`${city.name}-${city.lat}-${city.lon}`}>
                      <button
                        type="button"
                        onClick={() =>
                          applyLocation({ name: city.name, lat: city.lat, lon: city.lon })
                        }
                        className="flex w-full flex-col rounded-[8px] px-2 py-1.5 text-left transition-colors hover:bg-sage-soft/50"
                      >
                        <span className="text-sm font-medium text-forest">{city.name}</span>
                        {sub && <span className="text-xs text-forest-muted">{sub}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}

            {locateError && (
              <p role="alert" className="text-xs text-danger">
                {locateError}
              </p>
            )}

            {isAuto && weatherQuery.isError && (
              <p role="alert" className="text-xs text-danger">
                Gagal memuat cuaca live. Menampilkan cuaca manual sementara.
              </p>
            )}
          </div>

          <div className="h-px bg-sand" />

          {/* Weather mode & manual override */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-forest-muted">Atur Cuaca</span>
              {location && (
                <button
                  type="button"
                  onClick={handleSelectAuto}
                  aria-pressed={isAuto}
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors",
                    isAuto
                      ? "bg-sage text-forest"
                      : "bg-sand/70 text-forest-muted hover:bg-sand hover:text-forest",
                  )}
                >
                  Otomatis ({location.name})
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {WEATHER_OPTIONS.map((opt) => {
                const Icon = WEATHER_ICONS[opt.id];
                const selected = !isAuto && prefs.manualWeather === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleSelectManual(opt.id)}
                    className={cn(
                      "pressable flex items-center justify-center gap-1.5 rounded-[var(--radius-control)] border px-2 py-2 text-xs font-medium transition-colors",
                      selected
                        ? "border-sage-strong bg-sage-soft/75 text-forest"
                        : "border-sand bg-cream text-forest-muted hover:bg-sand/50 hover:text-forest",
                    )}
                  >
                    <Icon size={13} aria-hidden className="shrink-0" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
