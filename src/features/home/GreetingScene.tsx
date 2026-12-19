import { useId } from "react";
import type { TimeOfDay, WeatherCondition } from "../../lib/greetingWeather";

interface ScenePalette {
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  hillFar: string;
  hillMid: string;
  hillNear: string;
  celestial: string;
  celestialGlow: string;
  cloudMain: string;
  cloudShadow: string;
  darkText: boolean;
}

const BASE_PALETTES: Record<TimeOfDay, ScenePalette> = {
  morning: {
    skyTop: "#d9926e",
    skyMid: "#f0c597",
    skyBottom: "#f8ebd4",
    hillFar: "#8fa892",
    hillMid: "#628068",
    hillNear: "#3c5442",
    celestial: "#fff5d6",
    celestialGlow: "#f9cb87",
    cloudMain: "#fff6ea",
    cloudShadow: "#e5c3a8",
    darkText: true,
  },
  day: {
    skyTop: "#5c9bc4",
    skyMid: "#9ac7df",
    skyBottom: "#e2efe9",
    hillFar: "#88ab91",
    hillMid: "#5b8266",
    hillNear: "#365440",
    celestial: "#fff9e0",
    celestialGlow: "#fde396",
    cloudMain: "#ffffff",
    cloudShadow: "#c8dce6",
    darkText: true,
  },
  evening: {
    skyTop: "#493e5c",
    skyMid: "#b8644f",
    skyBottom: "#edb072",
    hillFar: "#6c4e56",
    hillMid: "#473b45",
    hillNear: "#282b2e",
    celestial: "#ffe6b8",
    celestialGlow: "#f29d5e",
    cloudMain: "#f4c095",
    cloudShadow: "#8d5354",
    darkText: false,
  },
  night: {
    skyTop: "#131e28",
    skyMid: "#213442",
    skyBottom: "#344e59",
    hillFar: "#263c44",
    hillMid: "#1b2d33",
    hillNear: "#111e22",
    celestial: "#f5eedc",
    celestialGlow: "#9bc0d9",
    cloudMain: "#465e6d",
    cloudShadow: "#263844",
    darkText: false,
  },
};

function getPalette(timeOfDay: TimeOfDay, weather: WeatherCondition): ScenePalette {
  const base = BASE_PALETTES[timeOfDay];

  if (weather === "clear") return base;

  if (weather === "cloudy") {
    if (timeOfDay === "morning") {
      return {
        ...base,
        skyTop: "#a49c96",
        skyMid: "#d4c3b4",
        skyBottom: "#ede3d6",
        cloudMain: "#f7f1e8",
        cloudShadow: "#bfb5ab",
      };
    }
    if (timeOfDay === "day") {
      return {
        ...base,
        skyTop: "#7c9ab0",
        skyMid: "#b2c5d1",
        skyBottom: "#dde5e4",
        cloudMain: "#f5f7f6",
        cloudShadow: "#a9bbc6",
      };
    }
    if (timeOfDay === "evening") {
      return {
        ...base,
        skyTop: "#423d4d",
        skyMid: "#875c58",
        skyBottom: "#c99674",
        cloudMain: "#d8a88c",
        cloudShadow: "#6d4c52",
      };
    }
    return {
      ...base,
      skyTop: "#172129",
      skyMid: "#273742",
      skyBottom: "#394c56",
    };
  }

  if (weather === "fog") {
    if (timeOfDay === "night") {
      return {
        ...base,
        skyTop: "#1d2930",
        skyMid: "#32434b",
        skyBottom: "#4e6168",
        hillFar: "#3c4f56",
        hillMid: "#2d3e44",
        hillNear: "#1e2c31",
      };
    }
    if (timeOfDay === "evening") {
      return {
        ...base,
        skyTop: "#5a535e",
        skyMid: "#9c857d",
        skyBottom: "#d4c2b2",
        hillFar: "#7c706e",
        hillMid: "#5b5556",
        hillNear: "#3c3d3e",
        darkText: false,
      };
    }
    return {
      ...base,
      skyTop: "#9aa8a4",
      skyMid: "#c3cec8",
      skyBottom: "#e4e7df",
      hillFar: "#9eada6",
      hillMid: "#7d9087",
      hillNear: "#5c7066",
      darkText: true,
    };
  }

  if (weather === "rain") {
    if (timeOfDay === "night") {
      return {
        ...base,
        skyTop: "#111921",
        skyMid: "#1d2b36",
        skyBottom: "#2b3d49",
        cloudMain: "#384b58",
        cloudShadow: "#1e2c36",
        darkText: false,
      };
    }
    if (timeOfDay === "evening") {
      return {
        ...base,
        skyTop: "#333340",
        skyMid: "#574d59",
        skyBottom: "#826b69",
        hillFar: "#4d4750",
        hillMid: "#36373f",
        hillNear: "#22262b",
        cloudMain: "#6f646d",
        cloudShadow: "#413d48",
        darkText: false,
      };
    }
    return {
      ...base,
      skyTop: "#495d69",
      skyMid: "#6f848f",
      skyBottom: "#9db0b5",
      hillFar: "#5d7375",
      hillMid: "#435959",
      hillNear: "#2c3f3d",
      cloudMain: "#8fa2ab",
      cloudShadow: "#5a6e78",
      darkText: false,
    };
  }

  // storm
  return {
    ...base,
    skyTop: timeOfDay === "night" ? "#0d131a" : "#222b36",
    skyMid: timeOfDay === "evening" ? "#3c3547" : "#344250",
    skyBottom: timeOfDay === "evening" ? "#634c54" : "#4e5f6b",
    hillFar: "#33424a",
    hillMid: "#233037",
    hillNear: "#151f23",
    cloudMain: "#465564",
    cloudShadow: "#25313d",
    darkText: false,
  };
}

export function isGreetingSceneDark(timeOfDay: TimeOfDay, weather: WeatherCondition): boolean {
  return !getPalette(timeOfDay, weather).darkText;
}

const STARS: readonly { cx: number; cy: number; r: number; o: number }[] = [
  { cx: 34, cy: 20, r: 1.1, o: 0.75 },
  { cx: 68, cy: 14, r: 0.9, o: 0.55 },
  { cx: 108, cy: 28, r: 1.2, o: 0.8 },
  { cx: 146, cy: 16, r: 0.8, o: 0.6 },
  { cx: 184, cy: 24, r: 1.1, o: 0.7 },
  { cx: 215, cy: 12, r: 1.3, o: 0.85 },
  { cx: 288, cy: 22, r: 1.0, o: 0.7 },
  { cx: 302, cy: 42, r: 0.8, o: 0.5 },
  { cx: 130, cy: 44, r: 0.9, o: 0.45 },
];

const RAIN_DROPS: readonly { x: number; y: number; len: number; o: number }[] = [
  { x: 42, y: 38, len: 18, o: 0.32 },
  { x: 74, y: 54, len: 22, o: 0.4 },
  { x: 106, y: 34, len: 16, o: 0.28 },
  { x: 138, y: 60, len: 20, o: 0.38 },
  { x: 168, y: 42, len: 22, o: 0.34 },
  { x: 196, y: 66, len: 18, o: 0.42 },
  { x: 224, y: 40, len: 24, o: 0.36 },
  { x: 254, y: 58, len: 20, o: 0.4 },
  { x: 284, y: 36, len: 22, o: 0.34 },
  { x: 306, y: 62, len: 18, o: 0.3 },
];

export function GreetingScene({
  timeOfDay,
  weather,
}: {
  timeOfDay: TimeOfDay;
  weather: WeatherCondition;
}) {
  const uid = useId().replace(/:/g, "");
  const p = getPalette(timeOfDay, weather);

  const skyId = `sky-${uid}`;
  const glowId = `glow-${uid}`;
  const fogId = `fog-${uid}`;
  const scrimId = `scrim-${uid}`;
  const bottomScrimId = `bottom-scrim-${uid}`;

  const showStars = timeOfDay === "night" && (weather === "clear" || weather === "cloudy");
  const showCelestial = weather === "clear" || weather === "cloudy" || weather === "fog";
  const showClouds = weather === "cloudy" || weather === "rain" || weather === "storm";
  const showRain = weather === "rain" || weather === "storm";
  const showStorm = weather === "storm";
  const showFog = weather === "fog";

  const sunPos =
    timeOfDay === "morning"
      ? { cx: 196, cy: 62, r: 18 }
      : timeOfDay === "day"
        ? { cx: 198, cy: 36, r: 16 }
        : timeOfDay === "evening"
          ? { cx: 194, cy: 76, r: 20 }
          : { cx: 196, cy: 38, r: 14 };

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 320 140"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 h-full w-full select-none"
    >
      <defs>
        <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={p.skyTop} />
          <stop offset="56%" stopColor={p.skyMid} />
          <stop offset="100%" stopColor={p.skyBottom} />
        </linearGradient>

        <radialGradient id={glowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={p.celestialGlow} stopOpacity="0.65" />
          <stop offset="100%" stopColor={p.celestialGlow} stopOpacity="0" />
        </radialGradient>

        <linearGradient id={fogId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={timeOfDay === "night" ? "#9ab0b8" : "#f7f2e8"} stopOpacity="0" />
          <stop offset="55%" stopColor={timeOfDay === "night" ? "#9ab0b8" : "#f7f2e8"} stopOpacity="0.52" />
          <stop offset="100%" stopColor={timeOfDay === "night" ? "#9ab0b8" : "#f7f2e8"} stopOpacity="0.18" />
        </linearGradient>

        <linearGradient id={scrimId} x1="0" y1="0" x2="1" y2="0.4">
          <stop
            offset="0%"
            stopColor={p.darkText ? "#f7f2e8" : "#111b20"}
            stopOpacity={p.darkText ? "0.64" : "0.52"}
          />
          <stop
            offset="58%"
            stopColor={p.darkText ? "#f7f2e8" : "#111b20"}
            stopOpacity={p.darkText ? "0.2" : "0.16"}
          />
          <stop
            offset="100%"
            stopColor={p.darkText ? "#f7f2e8" : "#111b20"}
            stopOpacity="0"
          />
        </linearGradient>

        <linearGradient id={bottomScrimId} x1="0" y1="0.35" x2="0" y2="1">
          <stop
            offset="0%"
            stopColor={p.darkText ? "#f7f2e8" : "#0e171c"}
            stopOpacity="0"
          />
          <stop
            offset="100%"
            stopColor={p.darkText ? "#f7f2e8" : "#0e171c"}
            stopOpacity={p.darkText ? "0.72" : "0.62"}
          />
        </linearGradient>
      </defs>

      {/* Sky */}
      <rect width="320" height="140" fill={`url(#${skyId})`} />

      {/* Stars at night */}
      {showStars &&
        STARS.map((s, idx) => (
          <circle
            key={idx}
            cx={s.cx}
            cy={s.cy}
            r={s.r}
            fill="#f7f2e8"
            opacity={weather === "cloudy" ? s.o * 0.45 : s.o}
          />
        ))}

      {/* Sun or crescent moon */}
      {showCelestial && (
        <g opacity={weather === "fog" ? 0.55 : weather === "cloudy" ? 0.78 : 1}>
          <circle cx={sunPos.cx} cy={sunPos.cy} r={sunPos.r * 2.5} fill={`url(#${glowId})`} />
          {timeOfDay === "night" ? (
            <path
              d={`M ${sunPos.cx + 3} ${sunPos.cy - 13} A 13 13 0 1 0 ${sunPos.cx + 12} ${sunPos.cy + 8} A 10.5 10.5 0 1 1 ${sunPos.cx + 3} ${sunPos.cy - 13} Z`}
              fill={p.celestial}
            />
          ) : (
            <circle cx={sunPos.cx} cy={sunPos.cy} r={sunPos.r} fill={p.celestial} />
          )}
        </g>
      )}

      {/* Rolling hills */}
      <path
        d="M0 104 Q56 80 122 94 T248 86 Q288 80 320 92 L320 140 L0 140 Z"
        fill={p.hillFar}
      />
      <path
        d="M0 116 Q72 94 148 108 T276 100 Q302 98 320 106 L320 140 L0 140 Z"
        fill={p.hillMid}
      />
      <path
        d="M0 128 Q84 114 176 124 T320 116 L320 140 L0 140 Z"
        fill={p.hillNear}
      />

      {/* Clouds */}
      {showClouds && (
        <g>
          <path
            d="M188 46 H276 C284 46 289 41 289 35 C289 29 283 24 276 24 C274 16 266 11 256 11 C246 11 238 17 235 25 C233 23 229 22 225 22 C216 22 209 28 208 36 C201 36 196 40 196 44 C196 45 197 46 188 46 Z"
            fill={p.cloudMain}
            opacity={weather === "storm" ? 0.92 : 0.88}
          />
          <path
            d="M200 46 H274 C280 46 284 43 285 39 C273 41 258 42 238 41 C222 40 209 42 200 46 Z"
            fill={p.cloudShadow}
            opacity="0.55"
          />
          <path
            d="M84 36 H156 C162 36 166 32 166 28 C166 23 161 20 155 20 C152 14 145 10 137 10 C128 10 121 15 119 22 C113 22 108 26 107 31 C100 31 94 33 84 36 Z"
            fill={p.cloudMain}
            opacity={weather === "cloudy" ? 0.75 : 0.85}
          />
          {(weather === "rain" || weather === "storm") && (
            <path
              d="M-8 34 H92 C98 34 103 30 103 25 C103 19 97 15 90 15 C87 8 78 4 68 4 C58 4 49 10 46 18 C39 17 31 20 28 26 C18 25 6 28 -8 34 Z"
              fill={p.cloudShadow}
              opacity="0.82"
            />
          )}
        </g>
      )}

      {/* Lightning glint for storm */}
      {showStorm && (
        <polygon
          points="242,46 233,66 241,66 235,84 252,60 243,60 250,46"
          fill="#fce7a2"
          opacity="0.9"
        />
      )}

      {/* Rain streaks */}
      {showRain && (
        <g stroke="#e6eff2" strokeWidth="1.25" strokeLinecap="round">
          {RAIN_DROPS.map((d, idx) => (
            <line
              key={idx}
              x1={d.x}
              y1={d.y}
              x2={d.x - 6}
              y2={d.y + d.len}
              opacity={showStorm ? d.o * 1.2 : d.o}
            />
          ))}
        </g>
      )}

      {/* Mist / fog bands */}
      {showFog && (
        <g>
          <rect x="0" y="64" width="320" height="44" fill={`url(#${fogId})`} />
          <ellipse
            cx="110"
            cy="96"
            rx="115"
            ry="13"
            fill={timeOfDay === "night" ? "#b4c6cc" : "#f7f2e8"}
            opacity="0.34"
          />
          <ellipse
            cx="248"
            cy="112"
            rx="105"
            ry="12"
            fill={timeOfDay === "night" ? "#b4c6cc" : "#f7f2e8"}
            opacity="0.38"
          />
        </g>
      )}

      {/* Subtle readability scrims for greeting + clock/weather */}
      <rect width="320" height="140" fill={`url(#${scrimId})`} />
      <rect width="320" height="140" fill={`url(#${bottomScrimId})`} />
    </svg>
  );
}
