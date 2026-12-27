import { test } from "node:test";
import assert from "node:assert/strict";
import { PLACES, SEED_TRIPS, placesByCity } from "../src/lib/data";
import { addDays, buildItinerary, computeCost, extraCost, isDate, tripCalendar } from "../src/lib/utils";
import { readTrip, tripLink } from "../src/lib/trip-share";
import { useApp } from "../src/lib/store";
import { settle } from "../src/lib/expenses";

test("calendar days stay aligned across leap days and year boundaries", () => {
  assert.equal(addDays("2024-02-28", 1), "2024-02-29");
  assert.equal(addDays("2025-12-31", 1), "2026-01-01");
  assert.equal(isDate("2025-02-29"), false);
  for (const trip of SEED_TRIPS) {
    assert.equal(trip.days, trip.itinerary.length);
    assert.equal(trip.endDate, trip.itinerary.at(-1)?.date);
  }
});

test("building short and long trips neither drops nor duplicates picks", () => {
  const places = placesByCity("Jaipur");
  for (const days of [1, 2, 3, 9]) {
    const plan = buildItinerary(places, days, "2026-12-29");
    assert.equal(plan.length, days);
    assert.deepEqual(plan.flatMap((d) => d.items.map((i) => i.placeId)), places.map((p) => p.id));
    assert.equal(plan.at(-1)?.date, addDays("2026-12-29", days - 1));
  }
});

test("a day trip has no overnight stay and activity costs scale per traveller", () => {
  const cost = computeCost([PLACES[0]], 1, 4);
  assert.equal(cost.stays, 0);
  assert.equal(cost.activities, PLACES[0].price * 4);
  assert.equal(cost.lines.reduce((n, line) => n + line.value, 0), cost.total);
});

test("calendar export uses fractional hours and rolls over midnight", () => {
  const trip = structuredClone(SEED_TRIPS[0]);
  trip.title = "Beach, city\nwalk";
  Object.assign(trip.itinerary[0].items[0], { time: "23:45", duration: "1.5 hrs" });
  const text = tripCalendar(trip);
  assert.match(text, /DTEND:20261213T011500/);
  assert.ok(text.includes("Beach\\, city\\nwalk"));
  assert.ok(text.includes("DTEND:20261212T142000"));
});

test("shared snapshots reconstruct curated stops without names or private notes", () => {
  for (const trip of structuredClone(SEED_TRIPS)) {
    trip.members[0].name = "PrivateName";
    trip.itinerary[0].items[0].note = "PrivateNote";
    const url = new URL(tripLink(trip), "https://example.com");
    assert.doesNotMatch(url.href, /PrivateName|PrivateNote/);
    const copy = readTrip(trip.id, url.hash);
    assert.equal(copy?.days, trip.days);
    assert.equal(copy?.members.length, trip.members.length);
    assert.deepEqual(copy?.itinerary.map((d) => d.items.map((i) => i.placeId)),
      trip.itinerary.map((d) => d.items.map((i) => i.placeId)));
  }
  assert.equal(readTrip("missing", "#trip=%"), undefined);
  assert.equal(readTrip("missing", "#trip={}"), undefined);
});

test("added stops retain cost and duration, and reordering retains time slots", () => {
  const trip = structuredClone(SEED_TRIPS[0]);
  useApp.setState({ trips: [trip] });
  useApp.getState().addPlaceToTrip(trip.id, PLACES[0].id);
  const getItems = () => useApp.getState().trips[0].itinerary[0].items;
  assert.equal(getItems().at(-1)?.cost, PLACES[0].price);
  assert.equal(getItems().at(-1)?.duration, PLACES[0].duration);
  const before = getItems();
  useApp.getState().moveTripItem(trip.id, 1, 0, 2);
  assert.deepEqual(getItems().map((i) => i.time), before.map((i) => i.time));
  assert.equal(getItems()[2].id, before[0].id);
});

test("a one-paise transfer is retained even when the payer is excluded", () => {
  const result = settle([{ paidBy: "A", splitWith: ["B"], amount: 0.01 }], ["A", "B"]);
  assert.deepEqual(result.settlementTransfers, [{ from: "B", to: "A", amount: 0.01 }]);
  assert.throws(() => settle([{ paidBy: "A", splitWith: [], amount: 2 }], ["A"]));
});

test("uneven splits and mixed payers settle exactly in minor units", () => {
  const members = ["A", "B", "C", "D"];
  for (let i = 1; i <= 200; i++) {
    const result = settle([
      { paidBy: "A", splitWith: members, amount: i / 100 },
      { paidBy: "C", splitWith: ["A", "B", "D"], amount: 12.01 },
    ], members);
    const net = Object.fromEntries(members.map((m) => [m, Math.round(result.balances[m] * 100)]));
    for (const t of result.settlementTransfers) {
      net[t.from] += Math.round(t.amount * 100);
      net[t.to] -= Math.round(t.amount * 100);
    }
    assert.deepEqual(Object.values(net), [0, 0, 0, 0]);
  }
});

test("a saved group limit can be lower than the trip budget", () => {
  const trip = { ...SEED_TRIPS[0], budget: 1000000 };
  assert.equal(extraCost(trip, [], PLACES[0]), 0);
  assert.ok(extraCost(trip, [], PLACES[0], 10000) > 0);
  assert.equal(computeCost([], 2, 2, { city: "Kyoto, Japan" }).total, computeCost([], 2, 2, { city: "Kyoto" }).total);
});
