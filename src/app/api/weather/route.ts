import { NextRequest, NextResponse } from "next/server";
import { addDays, isDate, weatherIcon, weatherLabel } from "@/lib/utils";

const DAY = 86400000;
const iso = (d: Date) => d.toISOString().slice(0, 10);

interface DailyApi {
  time?: string[];
  weather_code?: number[];
  temperature_2m_max?: number[];
  temperature_2m_min?: number[];
  precipitation_sum?: number[];
  wind_speed_10m_max?: number[];
}

function mapDays(data: DailyApi, dates: string[], start: string, source: "forecast" | "typical") {
  return dates.map((date, i) => {
    const idx = data.time?.indexOf(addDays(start, i)) ?? -1;
    const code = data.weather_code?.[idx];
    const max = data.temperature_2m_max?.[idx];
    const min = data.temperature_2m_min?.[idx];
    const rain = data.precipitation_sum?.[idx];
    const wind = data.wind_speed_10m_max?.[idx];
    if (idx < 0 || code == null || max == null || min == null || rain == null || wind == null ||
        ![code, max, min, rain, wind].every(Number.isFinite)) throw new Error("Incomplete weather");
    return {
      date, code, label: weatherLabel(code), icon: weatherIcon(code),
      tMax: Math.round(max), tMin: Math.round(min), rain: Math.round(rain * 10) / 10,
      wind: Math.round(wind), source,
    };
  });
}

interface ForecastDay {
  date: string;
  day: {
    condition: { text: string; code: number };
    maxtemp_c: number;
    mintemp_c: number;
    totalprecip_mm: number;
    maxwind_kph: number;
  };
}

// WeatherAPI.com integration helper
async function fetchWeatherApiKey(lat: number, lng: number, days = 7) {
  const apiKey = process.env.WEATHER_API_KEY;
  if (!apiKey) return null;

  try {
    const url = `https://api.weatherapi.com/v1/forecast.json?key=${apiKey}&q=${lat},${lng}&days=${days}&aqi=no&alerts=no`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000), next: { revalidate: 1800 } });
    if (!res.ok) return null;
    const data = await res.json();
    const forecastdays: ForecastDay[] = data?.forecast?.forecastday || [];

    return forecastdays.filter(({ day }) =>
      [day.maxtemp_c, day.mintemp_c, day.totalprecip_mm, day.maxwind_kph].every(Number.isFinite)
    ).map((fd) => {
      const label = fd.day.condition.text;
      const code = /thunder/i.test(label) ? 95 : /snow/i.test(label) ? 71 :
        /rain|drizzle|shower/i.test(label) ? 61 : fd.day.condition.code === 1000 ? 0 : 2;
      return {
        date: fd.date,
        code,
        label,
        icon: weatherIcon(code),
        tMax: Math.round(fd.day.maxtemp_c),
        tMin: Math.round(fd.day.mintemp_c),
        rain: fd.day.totalprecip_mm || 0,
        wind: Math.round(fd.day.maxwind_kph),
        source: "forecast" as const,
      };
    });
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const lat = Number(p.get("lat"));
  const lng = Number(p.get("lng"));
  const name = p.get("name") ?? "Destination";

  if (!p.get("lat")?.trim() || !p.get("lng")?.trim() || !Number.isFinite(lat) || !Number.isFinite(lng)
      || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return NextResponse.json({ error: "Valid coordinates required" }, { status: 400 });
  }

  const today = iso(new Date());
  const start = p.get("start") ?? today;
  const requestedEnd = p.get("end");
  if (!isDate(start) || (requestedEnd !== null && (!isDate(requestedEnd) || requestedEnd < start))) {
    return NextResponse.json({ error: "Invalid date range" }, { status: 400 });
  }
  const end = requestedEnd ?? addDays(start, 4);
  const dayCount = Math.min(16, (Date.parse(end) - Date.parse(start)) / DAY + 1);
  const targetDates = Array.from({ length: dayCount }, (_, i) => addDays(start, i));
  const diff = (Date.parse(start) - Date.parse(today)) / DAY;
  const useForecast = diff >= -1 && diff + dayCount <= 16;

  try {
    // If WeatherAPI.com key is configured and active, prefer it for live forecasts
    if (useForecast && diff >= 0 && diff + dayCount <= 7 && process.env.WEATHER_API_KEY) {
      const results = await fetchWeatherApiKey(lat, lng, diff + dayCount);
      const weatherApiDays = targetDates.map((date) => results?.find((day) => day.date === date));
      if (weatherApiDays.every(Boolean)) {
        return NextResponse.json({
          city: name,
          latitude: lat,
          longitude: lng,
          daily: weatherApiDays,
          source: "forecast",
          fetchedAt: new Date().toISOString(),
          attribution: "Powered by WeatherAPI.com",
        });
      }
    }

    // Keep forecast and historical observations distinct. Never repeat a partial
    // response as if it contained readings for the remaining days.
    const from = new Date(start);
    if (!useForecast) {
      const lastCompleteYear = new Date(today).getUTCFullYear() - 1;
      from.setUTCFullYear(Math.min(from.getUTCFullYear(), lastCompleteYear));
      if (iso(from) !== start && start.endsWith("-02-29") && from.getUTCMonth() === 2) from.setUTCDate(0);
      if (addDays(iso(from), dayCount - 1) >= addDays(today, -7)) from.setUTCFullYear(from.getUTCFullYear() - 1);
    }
    const host = useForecast ? "api.open-meteo.com/v1/forecast" : "archive-api.open-meteo.com/v1/archive";
    const url = `https://${host}?latitude=${lat}&longitude=${lng}` +
      "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max" +
      `&timezone=auto&start_date=${iso(from)}&end_date=${addDays(iso(from), dayCount - 1)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(6000), next: { revalidate: useForecast ? 1800 : 86400 } });
    if (!res.ok) throw new Error("Weather unavailable");
    const data = await res.json();
    const source = useForecast ? "forecast" : "typical";
    return NextResponse.json({
      city: name, latitude: lat, longitude: lng,
      daily: mapDays(data.daily, targetDates, iso(from), source),
      source, fetchedAt: new Date().toISOString(),
      attribution: useForecast ? "Weather data by Open-Meteo" : "Historical weather from Open-Meteo",
    });
  } catch {
    return NextResponse.json({ error: "Weather unavailable" }, { status: 502 });
  }
}
