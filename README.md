# KavachGo — Voice-First Parametric Income Protection

KavachGo is a mobile-first, voice-first parametric income-protection prototype built for India's delivery partners and ride-hailing drivers (Swiggy, Zomato, Uber, Rapido) across **Bengaluru, Delhi, Mumbai, and Chennai**.

When a measurable event (**rain >= 30 mm/hr**, **flood alert**, **heat >= 43°C**, **AQI >= 400**, **strike**, or **road closure**) crosses the threshold in a worker's zone, KavachGo confirms the ₹500 payout by voice and transfers it to UPI with zero claim forms or damage proof.

## Quick Start (Docker — One Command)

```bash
docker compose up --build
```

Open `http://localhost:3000`.  
No `.env` file or external API keys are required to start or demo KavachGo.

## Local Development & Tests

```bash
npm install
npm run dev
```

Run automated NLU, fuzzy matching, and parametric payout flow tests:

```bash
npm test
```

## Optional LLM Keys

Copy `.env.example` to `.env.local` if you want `/api/nlu` to use Gemini or OpenAI for live transcript normalization:

```bash
cp .env.example .env.local
```

When no key is set, `/api/nlu` shows `"LLM key not set — built-in multilingual NLU active"` in the Demo Panel and runs the built-in Hinglish/5-language NLU engine seamlessly.

## Core Capabilities

- **5 Native Languages + Code-Mixing**: `हिन्दी` (`hi-IN`), `தமிழ்` (`ta-IN`), `ಕನ್ನಡ` (`kn-IN`), `मराठी` (`mr-IN`), `English` (`en-IN`), plus Hinglish / Tanglish / Kanglish / Minglish normalization with automatic mid-conversation language following.
- **Real-Time Voice Flow**: Browser Web Speech API (`SpeechRecognition` + `speechSynthesis`), `"Hey Kavach"` wake mode, `Repeat` button, `Slow` speech toggle, and text-input fallback.
- **Safety Guardrails**: Spoken or tapped confirmation repeating the exact `₹500` payout or `₹29/week` plan price before executing any money step.
- **Noise & Ambiguity Recovery**: Confidence indicator, 3 likely-intent chips on low confidence, loud-environment tap-to-answer & voice callback mode after 2 consecutive failures, `"Simulate Noise"` demo toggle, and location disambiguation (`Bangalore` vs `Bengaluru Rural`, `Andheri East` vs `Andheri West`).
- **Demo Panel**: Live per-city/zone sliders for rainfall, temperature, AQI, flood alert, strike, and road closure, plus worker/policy toggles.

