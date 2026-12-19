import { describe, expect, it } from "vitest";
import {
  DEFAULT_GREETING_PREFS,
  getGreetingText,
  getTimeOfDay,
  mapWmoToWeather,
  sanitizeGreetingPrefs,
} from "./greetingWeather";

describe("greetingWeather", () => {
  it("maps hours to Indonesian time-of-day periods", () => {
    const at = (h: number) => new Date(2026, 0, 1, h, 30);
    expect(getTimeOfDay(at(0))).toBe("night");
    expect(getTimeOfDay(at(3))).toBe("night");
    expect(getTimeOfDay(at(4))).toBe("morning");
    expect(getTimeOfDay(at(10))).toBe("morning");
    expect(getTimeOfDay(at(11))).toBe("day");
    expect(getTimeOfDay(at(14))).toBe("day");
    expect(getTimeOfDay(at(15))).toBe("evening");
    expect(getTimeOfDay(at(17))).toBe("evening");
    expect(getTimeOfDay(at(18))).toBe("night");
    expect(getTimeOfDay(at(23))).toBe("night");
  });

  it("returns exact Indonesian greeting text", () => {
    expect(getGreetingText("morning")).toBe("Selamat Pagi");
    expect(getGreetingText("day")).toBe("Selamat Siang");
    expect(getGreetingText("evening")).toBe("Selamat Sore");
    expect(getGreetingText("night")).toBe("Selamat Malam");
  });

  it("maps WMO weather codes to visual conditions", () => {
    expect(mapWmoToWeather(0)).toBe("clear");
    expect(mapWmoToWeather(1)).toBe("clear");
    expect(mapWmoToWeather(2)).toBe("cloudy");
    expect(mapWmoToWeather(3)).toBe("cloudy");
    expect(mapWmoToWeather(45)).toBe("fog");
    expect(mapWmoToWeather(48)).toBe("fog");
    expect(mapWmoToWeather(53)).toBe("rain");
    expect(mapWmoToWeather(61)).toBe("rain");
    expect(mapWmoToWeather(80)).toBe("rain");
    expect(mapWmoToWeather(95)).toBe("storm");
    expect(mapWmoToWeather(99)).toBe("storm");
  });

  it("sanitizes corrupted or incomplete saved prefs", () => {
    expect(sanitizeGreetingPrefs(null)).toEqual(DEFAULT_GREETING_PREFS);
    expect(sanitizeGreetingPrefs({ mode: "auto", manualWeather: "invalid" })).toEqual({
      mode: "manual",
      manualWeather: "clear",
      location: null,
    });
    expect(
      sanitizeGreetingPrefs({
        mode: "auto",
        manualWeather: "rain",
        location: { name: "Jakarta", lat: -6.2, lon: 106.8 },
      }),
    ).toEqual({
      mode: "auto",
      manualWeather: "rain",
      location: { name: "Jakarta", lat: -6.2, lon: 106.8 },
    });
  });
});
