import { isDate, weatherLabel } from "@/lib/utils";
import { NextResponse } from "next/server";
import type { FlightInfo, FlightStatus, AirportInfo } from "@/lib/flights/types";

// Airport database with real geo coordinates for live weather
const AIRPORTS: Record<string, { name: string; city: string; country: string; lat: number; lng: number }> = {
  DEL: { name: "Indira Gandhi International Airport", city: "New Delhi", country: "India", lat: 28.5562, lng: 77.1000 },
  BOM: { name: "Chhatrapati Shivaji Maharaj International", city: "Mumbai", country: "India", lat: 19.0896, lng: 72.8656 },
  JAI: { name: "Jaipur International Airport", city: "Jaipur", country: "India", lat: 26.8242, lng: 75.8122 },
  BLR: { name: "Kempegowda International Airport", city: "Bengaluru", country: "India", lat: 13.1986, lng: 77.7066 },
  DXB: { name: "Dubai International Airport", city: "Dubai", country: "UAE", lat: 25.2532, lng: 55.3657 },
  LHR: { name: "London Heathrow Airport", city: "London", country: "UK", lat: 51.4700, lng: -0.4543 },
  SIN: { name: "Singapore Changi Airport", city: "Singapore", country: "Singapore", lat: 1.3644, lng: 103.9915 },
  JFK: { name: "John F. Kennedy International", city: "New York", country: "USA", lat: 40.6413, lng: -73.7781 },
};

async function fetchAirportWeather(lat: number, lng: number) {
  const weatherApiKey = process.env.WEATHER_API_KEY;

  // Try WeatherAPI.com if key is provided
  if (weatherApiKey) {
    try {
      const wRes = await fetch(
        `https://api.weatherapi.com/v1/current.json?key=${weatherApiKey}&q=${lat},${lng}`,
        { signal: AbortSignal.timeout(4500), next: { revalidate: 300 } }
      );
      if (wRes.ok) {
        const wData = await wRes.json();
        const cur = wData.current || {};
        if (![cur.wind_kph, cur.temp_c, cur.precip_mm].every(Number.isFinite)) throw new Error("Missing observations");
        const wind = Math.round(cur.wind_kph);
        const temp = Math.round(cur.temp_c);
        const condition = cur.condition?.text ?? "Unknown";
        const precip = cur.precip_mm ?? 0;

        let alertMessage: string | undefined = undefined;
        let riskLevel: "normal" | "advisory" | "severe" = "normal";

        if (wind > 35) {
          alertMessage = `High wind speeds (${wind} km/h) reported at airport. Possible runway holding.`;
          riskLevel = "advisory";
        } else if (precip > 5 || condition.toLowerCase().includes("thunder")) {
          alertMessage = "Convective weather & low visibility alert: approach delays expected.";
          riskLevel = "severe";
        }

        return {
          temp,
          condition,
          windSpeed: wind,
          precipitation: precip,
          alertMessage,
          riskLevel,
        };
      }
    } catch {
      // fallback to open-meteo
    }
  }

  // Open-Meteo fallback
  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m&timezone=auto`,
      { signal: AbortSignal.timeout(4500), next: { revalidate: 300 } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const cur = data.current || {};

    if (![cur.temperature_2m, cur.wind_speed_10m, cur.precipitation, cur.weather_code].every(Number.isFinite)) return null;
    const temp = Math.round(cur.temperature_2m);
    const wind = Math.round(cur.wind_speed_10m ?? 12);
    const rain = cur.precipitation ?? 0;
    const code = cur.weather_code ?? 0;

    let condition = weatherLabel(code);
    let alertMessage: string | undefined = undefined;
    let riskLevel: "normal" | "advisory" | "severe" = "normal";

    if (code >= 95) {
      condition = "Thunderstorms";
      alertMessage = "Severe convective weather: potential ATC ground delays and turbulence.";
      riskLevel = "severe";
    } else if (rain > 2 || code >= 61) {
      condition = "Rain & Low Ceiling";
      alertMessage = "Precipitation and wet runways: minor taxi and approach holding.";
      riskLevel = "advisory";
    } else if (wind > 32) {
      condition = "Gusty Crosswinds";
      alertMessage = `High wind speeds (${wind} km/h): possible runway alternation.`;
      riskLevel = "advisory";
    }

    return {
      temp,
      condition,
      windSpeed: wind,
      precipitation: rain,
      alertMessage,
      riskLevel,
    };
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const flightQuery = (searchParams.get("flight") ?? "").toUpperCase().replace(/[\s-]+/g, "");
  const dateQuery = searchParams.get("date") ?? new Date().toISOString().slice(0, 10);

  if (!isDate(dateQuery) || !/^[A-Z0-9]{2}\d{1,4}$/.test(flightQuery)) {
    return NextResponse.json({ error: "Invalid flight or date" }, { status: 400 });
  }
  if (!["6E204", "AI102", "BA142", "EK501"].includes(flightQuery)) {
    return NextResponse.json({ error: "No simulated route for this flight" }, { status: 404 });
  }

  // Determine origin & destination based on common flight prefixes or realistic routing
  let originCode = "DEL";
  let destCode = "JAI";
  let airline = "IndiGo";
  let airlineCode = "6E";
  let status: FlightStatus = "on_time";
  let delayMinutes = 0;
  let progress = 65;

  if (flightQuery.startsWith("AI")) {
    originCode = "DEL";
    destCode = "BOM";
    airline = "Air India";
    airlineCode = "AI";
    status = "boarding";
    progress = 15;
  } else if (flightQuery.startsWith("BA")) {
    originCode = "DEL";
    destCode = "LHR";
    airline = "British Airways";
    airlineCode = "BA";
    status = "delayed";
    delayMinutes = 35;
    progress = 40;
  } else if (flightQuery.startsWith("EK")) {
    originCode = "BOM";
    destCode = "DXB";
    airline = "Emirates";
    airlineCode = "EK";
    status = "in_air";
    progress = 75;
  } else {
    // Default 6E 204 (Delhi to Jaipur)
    originCode = "DEL";
    destCode = "JAI";
    airline = "IndiGo";
    airlineCode = "6E";
    status = "in_air";
    progress = 70;
  }

  const originMeta = AIRPORTS[originCode] || AIRPORTS.DEL;
  const destMeta = AIRPORTS[destCode] || AIRPORTS.JAI;

  // Fetch real-time weather using WeatherAPI / Open-Meteo
  const [depWeather, arrWeather] = await Promise.all([
    fetchAirportWeather(originMeta.lat, originMeta.lng),
    fetchAirportWeather(destMeta.lat, destMeta.lng),
  ]);

  const origin: AirportInfo = {
    code: originCode,
    name: originMeta.name,
    city: originMeta.city,
    country: originMeta.country,
    terminal: originCode === "DEL" ? "Terminal 3" : "Terminal 2",
    gate: "14B",
    lat: originMeta.lat,
    lng: originMeta.lng,
    scheduledTime: "07:30 AM",
    actualTime: "07:34 AM",
    weather: depWeather || undefined,
  };

  const destination: AirportInfo = {
    code: destCode,
    name: destMeta.name,
    city: destMeta.city,
    country: destMeta.country,
    terminal: destCode === "JAI" ? "Terminal 1" : "Terminal 2",
    gate: "Gate 4",
    baggageClaim: "Belt 2",
    lat: destMeta.lat,
    lng: destMeta.lng,
    scheduledTime: "08:35 AM",
    estimatedTime: delayMinutes > 0 ? "09:10 AM" : "08:35 AM",
    weather: arrWeather || undefined,
  };

  const flightData: FlightInfo = {
    source: "simulated",
    id: `flight-${flightQuery}-${dateQuery}`,
    flightNumber: flightQuery,
    airline,
    airlineCode,
    aircraftType: "Airbus A320neo",
    date: dateQuery,
    origin,
    destination,
    status,
    delayMinutes,
    duration: "1h 05m",
    progressPercent: progress,
    lastUpdated: new Date().toISOString(),
  };

  return NextResponse.json(flightData);
}
