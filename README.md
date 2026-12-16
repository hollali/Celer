<div align="center">

# ⚡ Celer

### Fast. Safe. Ghanaian.

A modern ride-hailing mobile app built for Ghana

![React Native](https://img.shields.io/badge/React_Native-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Expo](https://img.shields.io/badge/Expo-000020?style=for-the-badge&logo=expo&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)
![Clerk](https://img.shields.io/badge/Clerk-6C47FF?style=for-the-badge&logo=clerk&logoColor=white)
![Neon](https://img.shields.io/badge/Neon_DB-00E599?style=for-the-badge&logo=postgresql&logoColor=black)

> 🚧 **This project is actively under development.** Features and the tech stack may evolve as the project grows.

</div>

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Authentication (Clerk)](#authentication-clerk)
- [Database (Neon DB)](#database-neon-db)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

---

## Overview

**Celer** is a ride-hailing mobile application designed specifically for the Ghanaian market. Built with React Native and Expo, Celer connects riders and drivers across Ghana with a seamless, fast, and reliable booking experience.

The app prioritizes a smooth onboarding flow, secure social authentication, and a real-time experience tailored to local needs — including support for mobile money payments (coming soon) and Ghana-specific location services.

| | |
|---|---|
| **Platform** | iOS & Android (React Native + Expo) |
| **Market** | Ghana 🇬🇭 |
| **Status** | 🚧 Active Development |
| **Auth** | Clerk (Google, Facebook, Apple OAuth) |
| **Database** | Neon DB (Serverless PostgreSQL) |
| **Language** | TypeScript |

---

## Features

### ✅ Current Features

- Social authentication via Google, Facebook, and Apple (Clerk)
- Secure user session management and token handling
- Rider and driver account creation with profile setup
- Serverless PostgreSQL database via Neon DB
- Expo Router-based navigation with protected routes
- Clean, modern onboarding, sign-in, and sign-up screens
- **Dark mode** — Light, Dark, and System appearance modes with persistent theme switching
- **Accessibility** — WCAG-compliant labels, hints, roles, and states on all interactive elements
- **Payment options** — Paystack online payments and in-person cash payment selection
- **In-app chat** — Conversation list with search, filtering, pinned messages, and unread badges
- **Ride history** — Past rides with status filtering and spend tracking
- **Profile & settings** — Avatar upload, editable name/phone/bio, ride preferences and notification settings, stats, safety settings, legal & privacy controls
- **Rating & reviews** — Star rating with comments after completed rides, synced to driver averages
- **Live ride tracking** — Status timeline, route line and ETA, driver distance, trip map, call and message buttons
- **Push notifications** — Device token registration plus in-app alerts for ride and payment events
- **Mobile Money** — MTN MoMo, Vodafone Cash and AirtelTigo with provider auto-detection and number validation
- **Driver app** — Online/offline availability, nearby requests with pickup distance, accept/decline, arrived → start → complete, rider contact and navigation, earnings dashboard
- **Ride workflow** — Request from your current location → nearby driver accepts → driver arrives → trip starts → trip completes → pay → rate
- **Promo codes** — Validate offers in Promotions and redeem them for a discount at checkout
- **Safety toolkit** — Persisted trip sharing, emergency alerts, audio recording, trusted contacts (max 5) and check-in reminders
- **Support** — Live support conversations, support tickets with priority, FAQ search
- **Privacy controls** — Persisted analytics/marketing consent, data export, and data deletion with sign-out
- **Rider ↔ driver chat** — In-ride messaging from both the rider and driver apps
- **Background location** — Drivers share location while online and during rides (dev build for full background support)
- **AI support assistant** — Support conversations get instant answers from the Celer knowledge base, with optional LLM-written replies
- **Smart dispatch** — Nearby drivers ranked by pickup distance, rating and capacity instead of rating alone
- **Document checks** — Driver onboarding documents are compared with submitted details when an AI vision model is configured, otherwise queued for manual review

### 📋 Upcoming Features

- WebSocket-based live updates instead of polling
- OTP/PIN verification before a trip starts
- Vehicle type selection (Economy, Comfort, XL)
- Saved payment methods and in-app wallet
- In-app wallet and payout history for Mobile Money

---

## Ride Lifecycle

1. The rider opens Home; the device location is always the pickup point.
2. Choosing a destination shows a server fare quote, the route, ETA and nearby drivers.
3. Confirming creates a `requested` ride with **no driver assigned**.
4. Nearby online drivers see the request (with pickup distance); the first to accept wins it atomically.
5. The driver marks `arrived` at pickup, then starts the trip (`in_progress`).
6. Completing the trip sets `completed`; the rider pays with Paystack, Mobile Money or cash.
7. The rider rates the driver, which updates the driver's average rating.

Statuses: `requested → accepted → arrived → in_progress → completed`, or `canceled`. Payment is only allowed after completion, and only completed rides can be rated.

---

## Tech Stack

| Category | Technology | Purpose |
|---|---|---|
| Framework | React Native 0.88 | Cross-platform mobile app development |
| Framework | Expo SDK 58 | Developer tooling, build system & OTA updates |
| Language | TypeScript | Type-safe JavaScript throughout the codebase |
| Navigation | Expo Router | File-system based routing for React Native |
| Authentication | Clerk | Social OAuth, session management, user accounts |
| Database | Neon DB | Serverless PostgreSQL — scalable & cost-efficient |
| DB Client | @neondatabase/serverless | HTTP-based Postgres driver compatible with React Native |
| Styling | NativeWind v4 | Tailwind-style utilities with `dark:` variant theming |
| State | Zustand + React Context | Global location/driver state and theme state |
| Maps | Leaflet in a WebView | Lightweight map rendering with OpenStreetMap tiles |
| Routing/ETA | OSRM | Driving distance, duration and route geometry |
| Location | expo-location + expo-task-manager | Foreground and background driver tracking |
| Payments | Paystack | Cards and Mobile Money via the Paystack API |
| Notifications | expo-notifications | Push token registration and in-app updates |
| Testing | Jest + jest-expo | Unit tests for shared logic |
| CI | GitHub Actions | Typecheck, lint and tests on every push/PR |
| AI (optional) | OpenAI-compatible LLM | Support replies, ticket triage and document checks with deterministic fallbacks |

---

## Project Structure

```
celer/
├── app/                        # Expo Router screens & layouts
│   ├── (api)/                  # API route handlers
│   │   ├── ride+api.ts          # quotes, booking, active ride, history, cancel
│   │   ├── driver+api.ts        # nearby available drivers
│   │   ├── driver-ride+api.ts   # accept/arrive/start/complete, earnings, location
│   │   ├── chat+api.ts          # conversations
│   │   ├── messages+api.ts      # rider ↔ driver/support messages
│   │   ├── paystack+api.ts      # card, Mobile Money and webhook
│   │   ├── promotions+api.ts    # validate and redeem promo codes
│   │   ├── ratings+api.ts
│   │   ├── notifications+api.ts
│   │   ├── push-tokens+api.ts
│   │   ├── safety+api.ts
│   │   ├── support-tickets+api.ts
│   │   ├── legal-consents+api.ts
│   │   ├── saved-places+api.ts
│   │   └── user+api.ts
│   ├── (auth)/                 # Auth group (sign-in, sign-up, OAuth)
│   │   ├── sign-in.tsx
│   │   ├── sign-up.tsx
│   │   └── welcome.tsx
│   ├── (root)/                 # Protected app screens
│   │   ├── (tabs)/             # Bottom tab screens
│   │   │   ├── home.tsx
│   │   │   ├── rides.tsx
│   │   │   ├── chat.tsx
│   │   │   ├── profile.tsx
│   │   │   └── _layout.tsx
│   │   ├── appearance.tsx      # Theme settings (Light/Dark/System)
│   │   ├── edit-profile.tsx
│   │   ├── help.tsx
│   │   ├── legal.tsx
│   │   ├── messages/[id].tsx    # Message thread (rider or driver)
│   │   ├── notifications.tsx
│   │   ├── payment.tsx
│   │   ├── promotions.tsx
│   │   ├── rate-ride.tsx        # Post-trip rating
│   │   ├── ride-history.tsx
│   │   ├── safety.tsx
│   │   ├── track-ride.tsx       # Live ride tracking
│   │   └── _layout.tsx
│   ├── (driver)/               # Driver app (register, pending, tabs)
│   │   ├── (tabs)/
│   │   │   ├── index.tsx       # Nearby requests
│   │   │   ├── active.tsx      # Active ride
│   │   │   ├── earnings.tsx    # Earnings dashboard
│   │   │   └── profile.tsx
│   │   ├── register.tsx
│   │   └── pending.tsx
│   ├── _layout.tsx             # Root layout with Clerk + Theme providers
│   ├── global.css              # Tailwind / NativeWind global styles
│   └── +not-found.tsx
├── components/                 # Reusable UI components
│   ├── AppModal.tsx            # Modal wrapper (replaces react-native-modal)
│   ├── customButton.tsx
│   ├── DriverCard.tsx
│   ├── GlassView.tsx
│   ├── inputField.tsx          # Input with password visibility toggle
│   ├── Map.tsx                 # Leaflet map with markers and route line
│   ├── NetworkStatus.tsx
│   ├── PlaceInput.tsx          # Nominatim place search
│   ├── TokenSync.tsx           # Auth + push token registration
│   └── oAuth.tsx
├── lib/                        # Utilities, hooks, helpers
│   ├── ai.ts                   # Optional OpenAI-compatible LLM client
│   ├── ai-knowledge.ts         # Support knowledge base + FAQ matching
│   ├── support-assistant.ts    # Support replies (LLM or fallback)
│   ├── document-verification.ts# Driver document field checks
│   ├── dispatch.ts             # Driver ranking score
│   ├── accessibility.ts        # WCAG a11y factory helpers
│   ├── api-auth.ts             # Clerk token verification for API routes
│   ├── map.ts                  # OSRM routing/ETA and distance helpers
│   ├── momo.ts                 # Ghana phone normalization + provider detection
│   ├── push.ts                 # Client push registration
│   ├── push-server.ts          # Server push + in-app notification helper
│   ├── location-task.ts        # Background driver location task
│   ├── ride-status.ts          # Ride state rules (pay/cancel/active)
│   ├── ThemeContext.tsx        # Light/Dark/System theme provider
│   ├── fetch.ts                # Fetch wrapper with retry/timeout & useFetch
│   └── neon.ts                 # Neon DB client (server-side)
├── database/
│   ├── schema.sql              # Tables, indexes, triggers, migrations
│   ├── migrate.mjs             # Applies schema.sql
│   └── seed.mjs                # Sample data
├── __tests__/                  # Jest unit tests
├── .github/workflows/ci.yml     # Typecheck + lint + tests
├── constants/                  # App-wide constants & theme
├── assets/                     # Images, fonts, icons
├── app.json                    # Expo config
├── tailwind.config.js          # NativeWind config with custom dark tokens
└── package.json
```

---

## Getting Started

### Prerequisites

- Node.js 20 or higher
- npm or yarn
- Expo CLI via `npx expo` (no global install required)
- A [Clerk](https://clerk.com) account
- A [Neon DB](https://neon.tech) account
- A [Paystack](https://paystack.com) account (optional unless testing payments)
- [Expo Go](https://expo.dev/go) (SDK 58) on your phone — or an iOS/Android simulator
- A development build is required for full push notifications and background location

### Installation

1. **Clone the repository**

   ```bash
   git clone https://github.com/your-username/celer.git
   cd celer
   ```

2. **Install dependencies**

   ```bash
   npm install
   ```

3. **Set up environment variables**

   ```bash
   cp .env.example .env.local
   ```

   Fill in your Clerk and Neon DB keys (see [Environment Variables](#environment-variables) below).

4. **Apply the database schema**

   ```bash
   npm run migrate
   ```

5. **Start the development server**

   ```bash
   npm run dev
   ```

   Scan the QR code with Expo Go, or press `i` for iOS simulator / `a` for Android.

6. **Run the checks**

   ```bash
   npm run check   # typecheck + lint + tests
   ```

---

## Environment Variables

Create a `.env.local` file in the project root (Expo CLI loads it automatically, and the migration script reads it). **Never commit it to version control.**

```env
# ── Clerk Authentication ─────────────────────────────────────
EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_xxxxxxxxxxxx
CLERK_SECRET_KEY=sk_test_xxxxxxxxxxxx
# Match this with your Clerk Email verification setting: email_code or email_link
EXPO_PUBLIC_CLERK_EMAIL_VERIFICATION_STRATEGY=email_code

# ── Neon Database ────────────────────────────────────────────
DATABASE_URL=postgresql://user:pass@ep-xxx.neon.tech/dbname?sslmode=require

# ── Paystack (cards + Mobile Money) ──────────────────────────
PAYSTACK_SECRET_KEY=sk_test_xxxxxxxxxxxx

# ── Cloudinary (driver document uploads) ─────────────────────
EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME=your_cloud_name
EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET=your_upload_preset

# ── AI (optional) ────────────────────────────────────────────
# Any OpenAI-compatible chat completions endpoint. Without a key the app
# uses deterministic FAQ matching, keyword triage and manual doc review.
# AI_API_KEY=your_ai_key
# AI_BASE_URL=https://api.openai.com/v1
# AI_MODEL=gpt-4o-mini
# AI_TIMEOUT_MS=15000
```

Only `EXPO_PUBLIC_*` values are exposed to the client; secrets are read by API routes on the server.

---

## Authentication (Clerk)

Celer uses [Clerk](https://clerk.com) for authentication, supporting Google, Facebook, and Apple OAuth flows. Clerk handles session tokens, user management, and secure credential storage out of the box.

### Setup

1. Create a Clerk application at [clerk.com](https://clerk.com)
2. Enable **Google**, **Facebook**, and **Apple** as social providers in the Clerk dashboard
3. Copy your Publishable Key into `.env`
4. Set your OAuth redirect URL:
   - Development: `exp://your-ip:8081`
   - Production: your custom URI scheme
5. Ensure your local `EXPO_PUBLIC_CLERK_EMAIL_VERIFICATION_STRATEGY` matches the verification strategy configured in your Clerk dashboard, or sign-up will fail with `strategy_for_user_invalid`.

### Username Handling

Clerk may require a `username` field depending on your dashboard configuration. If username collection is enabled but not shown on the sign-up screen, auto-generate it in code and call `attemptMissingRequirements()` to complete sign-up. This is already handled in the current codebase.

---

## Database (Neon DB)

Celer uses [Neon DB](https://neon.tech) — a serverless PostgreSQL service — for its backend data layer. The `@neondatabase/serverless` package connects over HTTP, making it fully compatible with React Native without requiring any native modules.

### Database Client

```ts
// lib/neon.ts
import { neon } from "@neondatabase/serverless";

const sql = neon(process.env.DATABASE_URL!);

export default sql;
```

### Migrations

All schema changes live in `database/schema.sql` and are idempotent. Apply them with:

```bash
npm run migrate
```

The script also adds columns to existing databases (e.g. `rides.promo_code`, `rides.excluded_driver_ids`, `push_tokens`, `users.avatar_url`, `drivers.document_status`).

### Usage

```ts
import sql from "@/lib/neon";

// Parameterized query (safe from SQL injection)
const user = await sql`SELECT * FROM users WHERE id = ${userId}`;

// Insert
await sql`INSERT INTO users (name, email) VALUES (${name}, ${email})`;
```

### Metro Bundler Fix

If Metro throws errors about missing Node modules, add this to `metro.config.js`:

```js
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
config.resolver.unstable_enablePackageExports = true;

module.exports = config;
```

### ⚠️ Security Note

Direct database queries from the client are fine for development and prototyping. For production, route all database access through a secure backend API (e.g. Express, Hono, or serverless functions) that validates the Clerk session token before executing queries.

---

## Roadmap

| Status | Feature |
|---|---|
| ✅ Done | Social OAuth (Google, Facebook, Apple) via Clerk |
| ✅ Done | Neon DB integration & API route handlers |
| ✅ Done | Expo Router navigation with protected routes |
| ✅ Done | Dark mode (Light / Dark / System) with persistent theme |
| ✅ Done | WCAG accessibility labels, hints, roles, and states |
| ✅ Done | Payment page with Paystack and Cash options |
| ✅ Done | In-app chat with search, filtering, pinned messages |
| ✅ Done | Ride history with status filtering and spend tracking |
| ✅ Done | Profile, edit profile, safety, legal & privacy screens |
| ✅ Done | Appearance settings page (Light / Dark / System) |
| ✅ Done | Rating and review flow for completed rides |
| ✅ Done | Live ride tracking with status timeline and driver location |
| ✅ Done | Push notifications (Expo Notifications) |
| ✅ Done | Mobile Money payments (MTN MoMo, Vodafone, AirtelTigo) |
| ✅ Done | Driver earnings dashboard with 7-day chart |
| ✅ Done | Server-side dispatch: unassigned requests, accept/decline, arrived → start → complete |
| ✅ Done | Accurate fare quotes, route line and ETA |
| ✅ Done | Rider ↔ driver chat, call and navigation |
| ✅ Done | Background driver location (full background needs a dev build) |
| ✅ Done | Safety toolkit, support tickets, data export and deletion |
| ✅ Done | Promo codes applied at checkout |
| ✅ Done | Jest unit tests and GitHub Actions CI |
| ✅ Done | AI support assistant, ticket triage and dispatch ranking |
| ✅ Done | Driver document verification (AI vision or manual review) |
| ✅ Done | Profile editing with avatar upload, validation and unsaved-changes guard |
| 🔄 In Progress | Hardening the booking flow (OTP/PIN, vehicle types) |
| 📋 Planned | WebSocket-based live updates |
| 📋 Planned | Saved payment methods and in-app wallet |

---

## Testing & CI

```bash
npm test          # Jest unit tests
npm run typecheck # tsc --noEmit
npm run lint      # ESLint + Prettier
npm run check     # all three
```

Tests cover shared logic such as map distance/region helpers, Ghana phone normalization, ride state rules and the fetch wrapper. GitHub Actions (`.github/workflows/ci.yml`) runs typecheck, lint and tests on every push and pull request.

---

## Contributing

Contributions are welcome! Here's how to get involved:

1. Fork the repository
2. Create a feature branch — `git checkout -b feature/your-feature-name`
3. Commit your changes with a clear message
4. Open a pull request against the `main` branch

Please make sure your code follows the existing TypeScript conventions and that `npm run check` passes before submitting a PR.

---

## License

This project is licensed under the [MIT License](LICENSE).

---

<div align="center">

Built with ❤️ for Ghana &nbsp;•&nbsp; ⚡ Celer — Move Fast.

</div>
