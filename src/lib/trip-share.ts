import { CITIES, placeById, THEMES } from "./data";
import type { Trip } from "./types";
import { addDays, isDate } from "./utils";

// Share a read-only snapshot in the URL fragment. Omit names, free-text notes
// and profile data. The recipient can remix a separate local copy.
export function tripLink(trip: Trip) {
  const snapshot = {
    title: trip.title, destination: trip.destination, start: trip.startDate,
    budget: trip.budget, travellers: trip.members.length, theme: trip.theme, pace: trip.pace,
    days: trip.itinerary.map((d) => d.items.map((i) => [i.placeId, i.time])),
  };
  return `/share/${encodeURIComponent(trip.id)}#trip=${encodeURIComponent(JSON.stringify(snapshot))}`;
}

export function readTrip(id: string, hash: string): Trip | undefined {
  if (!hash.startsWith("#trip=") || hash.length > 50000) return;
  try {
    const value = JSON.parse(decodeURIComponent(hash.slice(6)));
    const city = CITIES.find((c) => c.name.toLowerCase() === value.destination?.trim().toLowerCase());
    if (!city || typeof value.title !== "string" || value.title.length > 250 ||
        !isDate(value.start) || !Number.isSafeInteger(value.budget) || value.budget < 0 ||
        !Number.isInteger(value.travellers) || value.travellers < 1 || value.travellers > 8 ||
        !THEMES.some((t) => t.id === value.theme) || !["relaxed", "balanced", "packed"].includes(value.pace) ||
        !Array.isArray(value.days) || !value.days.length || value.days.length > 21) return;
    const itinerary = value.days.map((items: [string, string][], i: number) => ({
      day: i + 1,
      date: addDays(value.start, i),
      items: items.map(([placeId, time], j) => {
        const place = placeById(placeId);
        if (!place || typeof time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error("Invalid stop");
        return { id: `stop-${i}-${j}`, placeId, time, duration: place.duration, cost: place.price };
      }),
    }));
    return {
      id, title: value.title, destination: city.name, country: city.country, lat: city.lat, lng: city.lng,
      startDate: value.start, endDate: addDays(value.start, itinerary.length - 1), days: itinerary.length,
      budget: value.budget, currency: "INR", theme: value.theme, pace: value.pace, cover: city.image,
      status: "planned", visibility: "public", createdAt: value.start, itinerary,
      members: Array.from({ length: value.travellers }, (_, i) => ({
        id: `member-${i}`, role: i ? "viewer" : "owner", name: `Traveller ${i + 1}`, color: "#0f9d8f",
      })),
    };
  } catch {
    return;
  }
}
