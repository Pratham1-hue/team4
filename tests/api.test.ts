import { test } from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { GET as weather } from "../src/app/api/weather/route";
import { GET as rates } from "../src/app/api/rates/route";
import { GET as train } from "../src/app/api/railways/track/route";
import { GET as flight } from "../src/app/api/flights/track/route";
import { POST as agent } from "../src/app/api/agent/route";
import { addDays } from "../src/lib/utils";

const request = (params: string) => new NextRequest("http://localhost/?" + params);
const post = (body: unknown) => new Request("http://localhost/", { method: "POST", body: JSON.stringify(body) });

test("invalid coordinates and reversed or impossible dates are rejected before fetching", async () => {
  for (const query of ["", "lat=10", "lat=&lng=0", "lat=91&lng=-2", "lat=2&lng=181",
    "lat=0&lng=0&start=2026-02-30", "lat=0&lng=0&start=2026-01-03&end=2026-01-02"]) {
    assert.equal((await weather(request(query))).status, 400);
  }
});

test("WeatherAPI results are selected by requested date and contain a display icon", async (t) => {
  const today = new Date().toISOString().slice(0, 10);
  const target = addDays(today, 2);
  process.env.WEATHER_API_KEY = "test";
  t.mock.method(globalThis, "fetch", async () => Response.json({
    forecast: { forecastday: [today, target].map((date) => ({
      date, day: { condition: { code: 1183, text: "Rain" }, maxtemp_c: 23, mintemp_c: 18, maxwind_kph: 12, totalprecip_mm: 4 },
    })) },
  }));
  const data = await (await weather(request(`lat=0&lng=0&start=${target}&end=${target}`))).json();
  assert.equal(data.daily.length, 1);
  assert.equal(data.daily[0].date, target);
  assert.equal(data.daily[0].icon, "🌧️");
});

test("partial weather responses never fabricate missing readings", async (t) => {
  delete process.env.WEATHER_API_KEY;
  t.mock.method(globalThis, "fetch", async () => Response.json({ daily: { time: [] } }));
  assert.equal((await weather(request("lat=0&lng=0"))).status, 502);
});

test("offline exchange rates use the requested base currency", async (t) => {
  t.mock.method(globalThis, "fetch", async () => { throw new Error("offline"); });
  const data = await (await rates(request("base=usd"))).json();
  assert.equal(data.rates.USD, 1);
  assert.equal(data.rates.INR, 1 / 0.0119);
  assert.equal(data.fallback, true);
  assert.equal((await rates(request("base=XYZ"))).status, 502);
});

test("transit reports the requested day, labels samples, and omits unavailable weather", async (t) => {
  t.mock.method(globalThis, "fetch", async () => { throw new Error("offline"); });
  assert.equal((await train(request(""))).status, 400);
  assert.equal((await flight(request(""))).status, 400);
  const railway = await (await train(request("train=12015&date=2027-01-01"))).json();
  assert.equal(railway.date, "2027-01-01");
  assert.equal(railway.source, "simulated");
  assert.equal((await train(request("train=99999"))).status, 404);
  const air = await (await flight(request("flight=BA-142"))).json();
  assert.equal(air.source, "simulated");
  assert.equal(air.destination.code, "LHR");
  assert.equal(air.origin.weather, undefined);
  assert.equal((await flight(request("flight=AI102&date=bad"))).status, 400);
});

test("bad chat requests return 400 and keyless recommendations stay in the requested city", async () => {
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.GEMINI_API_KEY;
  for (const body of [null, {}, { messages: "wrong" }, { messages: [] }]) {
    assert.equal((await agent(post(body))).status, 400);
  }
  const result = await (await agent(post({ messages: [{ role: "user", content: "food" }], context: { destination: "Goa" } }))).json();
  assert.equal(result.fallback, true);
  assert.doesNotMatch(result.reply, /Nishiki|Lassiwala/);
});
