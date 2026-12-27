# Yatri ✈️

**Plan once. Travel together.** Yatri is a browser-based trip planner with curated activities, estimated group budgets in INR, an encrypted document vault, and a packing checklist.

## Features and storage

- **Planning** uses a local catalogue for Jaipur, Goa, Bali and Kyoto. Estimates exclude flights. Group members can reply to a budget question by message, and the organizer records their replies locally. The planner warns when an estimate exceeds the group limit.
- **Trips** are saved in the current browser. Shared links contain a read-only snapshot of the title, itinerary, dates, budget and group size. Names, notes, votes and comments stay local. Anyone with a link can remix a private copy. Later edits require a new link.
- **Vault** uses a four-digit PIN to derive a Web Crypto key with PBKDF2 and encrypts files, metadata and recent activity with AES-GCM in IndexedDB. Use HTTPS or localhost. Keep a separate backup. Clearing site data or losing your PIN can make files unrecoverable. Biometric unlock is unavailable.
- **Older uploads** migrate after successful PIN entry. Legacy image previews can be recovered. Older versions stored placeholders for PDFs, so upload those originals again.
- **Vault links** share a separately encrypted copy. The decryption key stays in the URL fragment. Anyone with the full link can save a copy. The server holds up to 8 MiB per encrypted payload and 64 MiB total in one process. Choose 1 hour, 24 hours or 7 days. Links expire early on restart or if routed to a different process. Removing the local file does not revoke existing links. Use shared expiring storage for multi-instance deployment.
- **Transit** displays explicitly simulated flight and train routes. Airport weather uses current observations when available. Always check the carrier for actual departure details. No live carrier or PNR service is configured.
- **Expenses** uses separate ledgers for INR, USD, EUR, GBP, AED and THB. Choose participants for each expense and copy the settlement summary. The demo group and its starting INR expenses are examples.
- **Packing** saves individual trip checklists, compares packed weight with a 7 kg target, and highlights suggestions for the first seven days using forecasts or labeled historical observations.
- **Safety** includes a local directory, Hindi phrases and a user-entered medical card. Saving a card stores its contents unencrypted in this browser, independently of the Vault. Insurance documents are shown only while the Vault is unlocked.

## 🚀 Getting Started

```bash
# Clone the repository
git clone https://github.com/Pratham1-hue/team4.git
cd team4

# Install locked dependencies
npm ci

# Configure environment variables
cp .env.example .env.local

# Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. No API keys are required for the local planner.

### Verification

Run `npm test` for route, storage, sharing, settlement and itinerary regression tests. The tests use a simulated IndexedDB and mock provider responses. Run `npm run lint` and `npm run build` before committing. Use `npm start` after a successful build to check the production app.


---

## 🔑 Environment Variables

Configure your keys in `.env.local`:

| Variable | Provider | Purpose |
| :--- | :--- | :--- |
| `WEATHER_API_KEY` | [WeatherAPI.com](https://www.weatherapi.com/) | Live destination forecasts & airport weather hazard radar |
| `GEMINI_API_KEY` | Google AI Studio | Optional chat responses |
| `GEMINI_MODEL` | Google AI Studio | Optional model override |
| `ANTHROPIC_API_KEY` | Anthropic | Streaming chat and planner tools |
| `ANTHROPIC_MODEL` | Anthropic | Optional model override |

## 🗺️ Application Routes

| Route | Purpose |
| :--- | :--- |
| `/` | Landing page, trending destinations, and intake bar |
| `/plan` | AI chat intake, place picker, day-by-day itinerary, and map |
| `/trips` | My Trips library with filtering and remixing |
| `/trips/[id]` | Trip dashboard with itinerary, map, budget, and toolkit links |
| `/vault` | Encrypted Travel Vault with PIN unlock |
| `/flights` | Sample flight and train journeys with airport weather |
| `/expenses` | Group expense logger and settlement summary |
| `/packing` | Forecast-synced packing checklist with baggage weight monitor |
| `/safety` | Country emergency dialers, paramedic card, and phrasebook |
| `/share/[id]` | Read-only trip snapshot and remix |
| `/share/vault/[token]` | Temporary expiring share link viewer for encrypted documents |
| `/profile` | Travel DNA, dietary preferences, and travel pace |

---

## 🛠️ Tech Stack

* **Framework**: Next.js 16.5.3 (App Router with Turbopack)
* **Frontend**: React 19, TypeScript 5, Tailwind CSS v4, Framer Motion 14, Lucide React
* **State & Local Storage**: Zustand with localStorage & IndexedDB encrypted blob storage
* **Cryptography**: Web Crypto API (AES-256-GCM, PBKDF2)
* **Mapping**: Leaflet + OpenStreetMap + CARTO
* **External APIs**: WeatherAPI.com, Open-Meteo, open.er-api.com, Gemini, Anthropic

---

## 📄 License

MIT © 2026 Yatri. All rights reserved.
