"use client";

import { localDate } from "@/lib/utils";
import { useEffect, useState } from "react";
import {
  Plane,
  Train,
  Search,
  Sparkles,
  RefreshCw,
} from "lucide-react";
import { FlightTrackerCard } from "@/components/flights/flight-tracker-card";
import { TrainTrackerCard } from "@/components/flights/train-tracker-card";
import type { FlightInfo, TrainInfo } from "@/lib/flights/types";
import { Button, Input, Badge } from "@/components/ui";
import { useVault } from "@/lib/vault/store";
import { useApp } from "@/lib/store";

export default function FlightsTrackingPage() {
  const { documents, isLocked } = useVault();
  const { toast } = useApp();

  const [activeTab, setActiveTab] = useState<"flight" | "train">("flight");
  const [flightQuery, setFlightQuery] = useState("6E 204");
  const [trainQuery, setTrainQuery] = useState("12015");
  const [date, setDate] = useState(() => localDate());

  const [flight, setFlight] = useState({ number: "6E 204", date });
  const [train, setTrain] = useState({ number: "12015", date });
  const search = activeTab === "flight" ? flight : train;
  const [result, setResult] = useState<{
    search: typeof search;
    flight?: FlightInfo;
    train?: TrainInfo;
    error?: string;
  }>();
  const loading = result?.search !== search;
  const flightData = !loading && result?.flight;
  const trainData = !loading && result?.train;

  useEffect(() => {
    const controller = new AbortController();
    const route = activeTab === "flight" ? "flights" : "railways";
    const params = new URLSearchParams({ [activeTab]: search.number, date: search.date });
    fetch(`/api/${route}/track?${params}`, { signal: controller.signal })
      .then(async (res) => {
        const data = await res.json();
        if (controller.signal.aborted) return;
        if (res.ok) setResult({ search, [activeTab]: data });
        else setResult({ search, error: data.error ?? "Tracking unavailable" });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ search, error: "Unable to load this route. Try again." });
      });
    return () => controller.abort();
  }, [activeTab, search]);

  const handleSearchFlight = (number = flightQuery) => setFlight({ number: number.trim(), date });
  const handleSearchTrain = (number = trainQuery) => setTrain({ number: number.trim(), date });

  const handleAutoDetectFromVault = () => {
    if (isLocked) return toast("Vault locked", "Unlock the Travel Vault first.", "info");
    const pattern = activeTab === "flight" ? /\b([A-Z]\d|\d[A-Z]|[A-Z]{2})[ -]?(\d{1,4})\b/i : /\b(\d{5})\b/;
    for (const ticket of documents.filter((d) => d.category === "tickets")) {
      const match = `${ticket.documentNumber ?? ""} ${ticket.name}`.match(pattern);
      if (!match) continue;
      if (activeTab === "flight") {
        const number = `${match[1].toUpperCase()} ${match[2]}`;
        setFlightQuery(number);
        handleSearchFlight(number);
      } else {
        setTrainQuery(match[1]);
        handleSearchTrain(match[1]);
      }
      return;
    }
    toast("No matching ticket", `Include the ${activeTab} number in the ticket name or ID.`, "info");
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-line pb-6">
        <div>
          <div className="flex items-center gap-2">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent text-accent-fg shadow-md">
              <Plane size={22} />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-extrabold tracking-tight text-fg">
                  Transit Tracker
                </h1>
                <Badge variant="green" className="text-[10px]">
                  Simulated routes
                </Badge>
              </div>
              <p className="text-xs text-muted mt-0.5">
                Schedules, gates and platforms are examples. Confirm your journey with the carrier.
              </p>
            </div>
          </div>
        </div>

        {/* Auto-detect from Vault button */}
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="soft"
            onClick={handleAutoDetectFromVault}
            className="border border-accent/30 shadow-sm"
          >
            <Sparkles size={14} className="text-accent" />
            <span>Auto-Detect from Vault</span>
          </Button>
        </div>
      </div>

      {/* Transit Mode Tabs */}
      <div className="mt-6 flex items-center justify-between gap-3">
        <div className="flex rounded-2xl border border-line bg-card p-1">
          <button
            onClick={() => { setActiveTab("flight"); handleSearchFlight(); }}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all ${
              activeTab === "flight"
                ? "bg-accent text-accent-fg shadow-sm"
                : "text-muted hover:text-fg"
            }`}
          >
            <Plane size={14} />
            <span>Flight Tracking</span>
          </button>
          <button
            onClick={() => { setActiveTab("train"); handleSearchTrain(); }}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all ${
              activeTab === "train"
                ? "bg-accent text-accent-fg shadow-sm"
                : "text-muted hover:text-fg"
            }`}
          >
            <Train size={14} />
            <span>Indian Railways (IRCTC)</span>
          </button>
        </div>

        <span className="text-xs text-muted hidden sm:inline">
          Sample journeys only
        </span>
      </div>

      {/* Search Toolbar */}
      <div className="mt-4 rounded-2xl border border-line bg-card p-4">
        {activeTab === "flight" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSearchFlight();
            }}
            className="grid grid-cols-1 sm:grid-cols-12 gap-3"
          >
            <div className="sm:col-span-5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-muted mb-1 block">
                Flight Number (e.g. 6E 204, AI 102, BA 142)
              </label>
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <Input
                  required value={flightQuery}
                  onChange={(e) => setFlightQuery(e.target.value)}
                  placeholder="e.g. 6E 204 or AI 102"
                  className="pl-8"
                />
              </div>
            </div>

            <div className="sm:col-span-4">
              <label className="text-[10px] font-bold uppercase tracking-wider text-muted mb-1 block">
                Flight Date
              </label>
              <Input required type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>

            <div className="sm:col-span-3 flex items-end">
              <Button type="submit" disabled={loading} className="w-full">
                <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
                <span>{loading ? "Tracking..." : "Track Flight"}</span>
              </Button>
            </div>
          </form>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSearchTrain();
            }}
            className="grid grid-cols-1 sm:grid-cols-12 gap-3"
          >
            <div className="sm:col-span-5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-muted mb-1 block">
                Train number (e.g. 12015)
              </label>
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <Input
                  required value={trainQuery}
                  onChange={(e) => setTrainQuery(e.target.value)}
                  placeholder="e.g. 12015 Shatabdi Express"
                  className="pl-8"
                />
              </div>
            </div>

            <div className="sm:col-span-4">
              <label className="text-[10px] font-bold uppercase tracking-wider text-muted mb-1 block">
                Journey Date
              </label>
              <Input required type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>

            <div className="sm:col-span-3 flex items-end">
              <Button type="submit" disabled={loading} className="w-full">
                <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
                <span>{loading ? "Tracking..." : "Track Train"}</span>
              </Button>
            </div>
          </form>
        )}
      </div>

      {/* Quick Picks for Demo */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-muted">
        <span className="font-semibold text-fg">Sample routes</span>
        {activeTab === "flight" ? (
          <>
            {["6E 204 (DEL → JAI)", "AI 102 (DEL → BOM)", "BA 142 (DEL → LHR)", "EK 501 (BOM → DXB)"].map(
              (f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => {
                    const num = f.split(" ")[0] + " " + f.split(" ")[1];
                    setFlightQuery(num);
                    handleSearchFlight(num);
                  }}
                  className="rounded-lg bg-card border border-line px-2 py-0.5 text-[11px] hover:border-accent hover:text-accent transition-colors"
                >
                  {f}
                </button>
              )
            )}
          </>
        ) : (
          <>
            {["12015 (Ajmer Shatabdi)"].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  const num = t.split(" ")[0];
                  setTrainQuery(num);
                  handleSearchTrain(num);
                }}
                className="rounded-lg bg-card border border-line px-2 py-0.5 text-[11px] hover:border-accent hover:text-accent transition-colors"
              >
                {t}
              </button>
            ))}
          </>
        )}
      </div>

      {/* Results Section */}
      <div className="mt-6">
        {loading ? <p role="status">Loading route…</p> : result?.error ? <p role="alert">{result.error}</p> : activeTab === "flight" ? (
          flightData ? (
            <FlightTrackerCard flight={flightData} onRefresh={() => handleSearchFlight()} />
          ) : (
            <div className="py-12 text-center text-xs text-muted">No flight details loaded.</div>
          )
        ) : trainData ? (
          <TrainTrackerCard train={trainData} />
        ) : (
          <div className="py-12 text-center text-xs text-muted">No railway details loaded.</div>
        )}
      </div>
    </div>
  );
}
