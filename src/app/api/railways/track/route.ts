import { isDate } from "@/lib/utils";
import { NextResponse } from "next/server";
import type { TrainInfo, TrainStation } from "@/lib/flights/types";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const trainQuery = searchParams.get("train") ?? "";
  const date = searchParams.get("date") ?? new Date().toISOString().slice(0, 10);
  if (!isDate(date) || !/^\d{5}$/.test(trainQuery)) {
    return NextResponse.json({ error: "Invalid train or date" }, { status: 400 });
  }
  if (trainQuery !== "12015" || searchParams.has("pnr")) {
    return NextResponse.json({ error: "No simulated route for this selection" }, { status: 404 });
  }

  const stations: TrainStation[] = [
    {
      code: "NDLS",
      name: "New Delhi",
      platform: "PF 2",
      scheduledDeparture: "06:10 AM",
      actualDeparture: "06:12 AM",
      delayMinutes: 2,
      passed: true,
    },
    {
      code: "DEC",
      name: "Delhi Cantt",
      platform: "PF 1",
      scheduledArrival: "06:38 AM",
      scheduledDeparture: "06:40 AM",
      actualArrival: "06:39 AM",
      actualDeparture: "06:41 AM",
      delayMinutes: 1,
      passed: true,
    },
    {
      code: "GGN",
      name: "Gurgaon",
      platform: "PF 1",
      scheduledArrival: "06:56 AM",
      scheduledDeparture: "06:58 AM",
      actualArrival: "06:57 AM",
      actualDeparture: "06:59 AM",
      delayMinutes: 1,
      passed: true,
    },
    {
      code: "RE",
      name: "Rewari Junction",
      platform: "PF 3",
      scheduledArrival: "07:45 AM",
      scheduledDeparture: "07:47 AM",
      actualArrival: "07:46 AM",
      actualDeparture: "07:48 AM",
      delayMinutes: 1,
      passed: true,
    },
    {
      code: "AWR",
      name: "Alwar Junction",
      platform: "PF 2",
      scheduledArrival: "08:42 AM",
      scheduledDeparture: "08:45 AM",
      actualArrival: "08:44 AM",
      actualDeparture: "08:46 AM",
      delayMinutes: 1,
      passed: false,
    },
    {
      code: "JP",
      name: "Jaipur Junction",
      platform: "PF 1",
      scheduledArrival: "10:40 AM",
      actualArrival: "10:42 AM",
      delayMinutes: 2,
      passed: false,
    },
  ];

  const trainData: TrainInfo = {
    source: "simulated",
    id: `train-${trainQuery}-${date}`,
    trainNumber: trainQuery,
    trainName: "Ajmer Shatabdi Express",
    date,
    origin: {
      code: "NDLS",
      name: "New Delhi",
      platform: "Platform 2",
      departureTime: "06:10 AM",
    },
    destination: {
      code: "JP",
      name: "Jaipur Junction",
      platform: "Platform 1",
      arrivalTime: "10:40 AM",
    },
    currentLocation: {
      stationName: "Approaching Alwar Junction",
      stationCode: "AWR",
      speedKmH: 112,
      delayMinutes: 1,
      status: "on_time",
    },
    stations,
    coaches: ["E1", "E2", "C1", "C2", "C3", "C4", "C5", "C6", "C7", "C8"],
    lastUpdated: new Date().toISOString(),
    weatherAlert: {
      condition: "Clear weather along corridor",
      temp: 24,
    },
  };

  return NextResponse.json(trainData);
}
