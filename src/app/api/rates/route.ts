import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const base = (req.nextUrl.searchParams.get("base") ?? "INR").trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(base)) return NextResponse.json({ error: "Invalid currency" }, { status: 400 });
  try {
    const res = await fetch(`https://open.er-api.com/v6/latest/${base}`, { signal: AbortSignal.timeout(5000), next: { revalidate: 3600 } });
    if (!res.ok) throw new Error(`rates ${res.status}`);
    const data = await res.json();
    if (data.result !== "success") throw new Error("rates provider error");
    const wanted = [base, "THB", "INR", "USD", "EUR", "GBP", "JPY", "IDR", "AED", "SGD"];
    const rates: Record<string, number> = {};
    wanted.forEach((c) => {
      if (data.rates?.[c]) rates[c] = data.rates[c];
    });
    return NextResponse.json({
      base,
      rates,
      updated: data.time_last_update_utc,
      attribution: "Exchange rates by open.er-api.com",
    });
  } catch {
    const inr: Record<string, number> = {
      INR: 1, USD: 0.0119, EUR: 0.011, GBP: 0.0094, JPY: 1.79, IDR: 189.5, AED: 0.0437, SGD: 0.016,
    };
    if (!inr[base]) return NextResponse.json({ error: "Rates unavailable" }, { status: 502 });
    return NextResponse.json(
      {
        base,
        rates: Object.fromEntries(Object.entries(inr).map(([code, value]) => [code, value / inr[base]])),
        updated: null,
        attribution: "Fallback indicative rates",
        fallback: true,
      },
      { status: 200 }
    );
  }
}
