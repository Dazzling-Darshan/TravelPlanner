# Design Document

All domain terms in this document follow [UBIQUITOUS_LANGUAGE.md](./UBIQUITOUS_LANGUAGE.md).

---

## Six Rules the Product Enforces

1. **Traveler Trips stay private; only Organisers can publish public Trips.**
   When a **Traveler** creates or updates a **Trip**, the server forces `isPublic` to `false`, **Capacity** to `1`, and price/Token Deposit to `0`, and blocks anyone other than the creator (or an `approved` **Booking** member) from viewing that **Trip** (`server/routes/trips.js:21-41`, `server/routes/trips.js:166-170`, `server/routes/trips.js:213-237`).

2. **A Traveler cannot join a private Trip, their own Trip, a duplicate Booking, or a full Trip.**
   Submitting a **Booking** checks that the target **Trip** is a public **Organiser** **Trip**, the requester is not the owner, no existing **Booking** exists for that **Traveler** and **Trip**, and `approved` **Bookings** are strictly below **Capacity** (`server/routes/bookings.js:30-55`).

3. **Only the owning Organiser can validate a Booking or settle Remaining Balance, and rejection refunds the Token Deposit.**
   Non-**Organisers** and non-owners are blocked (`403`), approvals re-check **Capacity**, rejecting or revoking automatically marks a paid **Token Deposit** as `refunded`, and **Remaining Balance** can only be marked `paid` once the **Booking** is `approved` (`server/routes/organiser.js:59-86`, `server/routes/organiser.js:127-137`).

4. **Crew Group Chat is limited to approved members and the Trip Organiser; Inquiry DMs only connect a Traveler and the Organiser.**
   Unapproved **Travelers** on a public **Organiser** **Trip** can open an **Inquiry DM** with the **Organiser**, but **Crew Group Chat** (`trip_<tripId>`) and **Traveler**-to-**Traveler** private DMs are rejected (`server/routes/messages.js:12-34`, `server/routes/messages.js:135-161`, `server/index.js:219-248`).

5. **Only an approved Traveler on a Trip can submit a Review, and Organisers cannot review their own Trip.**
   Posting a **Review** requires a 1–5 rating and non-empty comment (max 600 chars), rejects the **Trip**'s **Organiser** (`403`), rejects **Travelers** without an `approved` **Booking** (`403`), and restricts deletion to the **Review**'s author (`server/routes/reviews.js:64-91`, `server/routes/reviews.js:137-139`, `server/models/Review.js:19-33`).

6. **Only an Administrator can govern platform-wide Users, Trips, Bookings, and Reviews, and cannot demote or delete themselves.**
   Every `/api/admin/*` endpoint enforces `verifyAdmin` (`403` for non-admin **Sessions**), blocks self-demotion or self-deletion, and cascade-cleans related **Trips**, **Bookings**, **Messages**, **Reviews**, and **Notifications** on removal (`server/middleware/authMiddleware.js:30-38`, `server/routes/admin.js:14-142`, `server/routes/admin.js:197-218`).

---

## Three Design Decisions

### 1. Centralised Session & Role Gatekeeping (`verifyToken` / `verifyOrganiser` / `verifyAdmin`)
- **Principle Applied:** Single Responsibility Principle (SRP) & Boundary Separation (separating **Session** authentication and **Organiser** / **Administrator** authorization from route business logic).
- **Where It Lives:** `server/middleware/authMiddleware.js:4-38`, `server/routes/organiser.js:10-112`, and `server/routes/admin.js:14`.
- **What It Looked Like Before & Why We Changed It:** Earlier (before commit `c6ca77a`), `server/routes/trips.js` still imported `jsonwebtoken`, and `server/routes/organiser.js` routes only used `verifyToken` (`server/routes/organiser.js:10-42` prior to `c6ca77a`), meaning any logged-in **Traveler** could call **Organiser** endpoints unless checked manually inside each handler. We standardized on MongoDB-backed **Sessions** inside `verifyToken` and switched all `organiser.js` routes to `verifyOrganiser` so role enforcement lives in one reusable gate before any controller runs.

### 2. Extracting Pure Pricing, Balance, and Capacity Rules Out of React Components
- **Principle Applied:** Single Responsibility Principle (SRP) & Common Closure Principle (grouping rules that change together in pure, framework-free modules).
- **Where It Lives:** `client/src/utils/tokenCalculator.js:13-86`, `client/src/utils/paymentLedger.js:4-24`, `client/src/utils/tripAvailability.js:4-60` (imported by `client/src/view-trip/index.jsx:10-12` and `client/src/pages/OrganiserDashboard.jsx:13-14`).
- **What It Looked Like Before & Why We Changed It:** Before commit `f6a5327`, **Token Deposit** tiers, **Remaining Balance** math, and **Capacity** / countdown labels lived inline inside React UI components (`PaymentModal.jsx`, `ViewDetails.jsx`, `OrganiserDashboard.jsx`), duplicating logic across **Traveler** and **Organiser** screens and coupling pure math to JSX state. Moving them into standalone functions ensured consistent ledger/deposit numbers across views and made them directly testable without a DOM.

### 3. Splitting Pre-Approval Inquiry DM Access from Crew Group Chat (`getTripPermissions`)
- **Principle Applied:** Interface Segregation / Open-Closed Principle (separating `canGroupChat` from `canInquiryDm` instead of a single all-or-nothing access boolean).
- **Where It Lives:** `server/routes/messages.js:12-34` and `server/index.js:158-248`.
- **What It Looked Like Before & Why We Changed It:** Before commit `0f6d8c9`, `server/routes/messages.js` used a single `verifyTripAccess` helper that returned `403` to anyone who was neither the creator nor an `approved` **Booking** holder, which blocked prospective **Travelers** from asking an **Organiser** questions before paying a **Token Deposit**. Replacing it with `getTripPermissions` separated `canInquiryDm` (allowed on public **Organiser** **Trips** strictly toward the **Organiser**) from `canGroupChat` (still strictly `approved` members and owner), preserving **Crew Group Chat** privacy while enabling pre-booking Q&A.

---

## One Boundary

- **External Geospatial & Generative AI Adapter (`client/src/service/AIModel.jsx:1-641`):**
  - Core **Trip**, **Itinerary**, **Place**, and **Accommodation** structures stop at `generateTripPlan` (`client/src/service/AIModel.jsx:254-311`), which wraps three volatile external HTTP/SDK dependencies: **OpenStreetMap Nominatim** (`geocodeLocation`, `client/src/service/AIModel.jsx:8-30`), **OpenStreetMap Overpass & Wikipedia** (`fetchRealHotels` / `fetchTouristPlaces`, `client/src/service/AIModel.jsx:90-251`), and **Google Gemini SDK** (`createSmartItinerary`, `client/src/service/AIModel.jsx:314-471`).
  - It protects the React UI and MongoDB **Trip** persistence from third-party API downtime, rate limits, malformed JSON (`parseAiJson`, `client/src/service/AIModel.jsx:391-395`), and LLM placeholder hallucinations (`client/src/service/AIModel.jsx:401-414`) by falling back deterministically to `defaultItineraryGrouping` (`client/src/service/AIModel.jsx:474-541`) and `getFallbackData` (`client/src/service/AIModel.jsx:544-625`).

---

## AI Use

- **Tools Used & For What:**
  - **Antigravity:** Used to diagnose and fix client/server security bugs, refine UI/dashboard flows, build the isolated `tests/` suite (unit tests, Express route integration tests, and Postman Collection v2.1 + CLI runner), and structure project documentation.
  - **Google Gemini (`@google/generative-ai`):** Used inside the application (`client/src/service/AIModel.jsx:372-389`) to organize real-world **Places** into day-by-day **Itineraries**.
- **One AI Suggestion We Rejected, and Why:**
  - **Rejected Suggestion:** Storing JWT auth tokens in browser `localStorage` and attaching `Authorization: Bearer ...` headers via Axios interceptors (still visible in the removed-JWT comments at `server/middleware/authMiddleware.js:1` and `client/src/service/api.jsx:14`).
  - **Why We Rejected It:** `localStorage` tokens are readable by any XSS script on the page and require manual token synchronization for WebSockets. We instead enforced MongoDB-backed **Sessions** with `httpOnly` cookies (`server/index.js:77-98`, `client/src/context/AuthContext.jsx:6`)—configured with `SameSite=None; Secure` and `CLIENT_URL` CORS allowlisting (`server/index.js:41-65`) for split Render deployments—so credentials never touch client JavaScript and Socket.IO shares the exact same verified **Session** (for both password and Google Sign-In).
