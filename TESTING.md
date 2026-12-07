# Testing Report

All tests live in the isolated `tests/` workspace (`npm test --prefix tests`, Node.js `v22.17.0` `node:test`, 49 passing tests across 14 suites).

## Product Rules Coverage

| Rule | Test `file:line` | If untested — what stops you |
|---|---|---|
| **Rule 1:** Traveler Trips stay private; only Organisers can publish public Trips (`server/routes/trips.js:21-41`, `server/routes/trips.js:166-170`, `server/routes/trips.js:213-237`) | `tests/server/tripsRoutes.test.mjs:18-70` (creation privacy), `tests/server/tripsRoutes.test.mjs:98-123` (401/403 on private fetch) | Tested for `POST /api/trips` and `GET /api/trips/:id`. Only `PUT /api/trips/:id` non-organiser downgrade (`server/routes/trips.js:166-170`) is not explicitly asserted. |
| **Rule 2:** Traveler cannot join private Trip, own Trip, duplicate Booking, or full Trip (`server/routes/bookings.js:30-55`) | `tests/server/bookingsRoutes.test.mjs:17-59` (private trip 403 & full Capacity 400), `tests/server/organiserRoutes.test.mjs:35-70` (approval Capacity 400) | Private-trip and Capacity limits are tested; self-join (`server/routes/bookings.js:36-38`) and duplicate-Booking (`server/routes/bookings.js:48-55`) branches are not directly asserted in `bookingsRoutes.test.mjs` due to time scope. |
| **Rule 3:** Only owning Organiser can validate Booking or settle Remaining Balance; rejection refunds Token Deposit (`server/routes/organiser.js:59-86`, `server/routes/organiser.js:127-137`) | `tests/server/organiserRoutes.test.mjs:16-33` (403 non-organiser), `tests/server/organiserRoutes.test.mjs:71-122` (refund on reject & approved-only balance settle) | Role gate, refund state, and approved-only balance settlement are tested; cross-organiser ownership mismatch (`server/routes/organiser.js:59-61`) is only tested via `DELETE /api/trips/:id` (`tests/server/tripsRoutes.test.mjs:143-144`). |
| **Rule 4:** Crew Group Chat is limited to approved members and Organiser; Inquiry DMs only connect Traveler and Organiser (`server/routes/messages.js:12-34`, `server/routes/messages.js:135-161`, `server/index.js:219-248`) | `tests/server/postmanCollection.test.mjs:364-379` (happy-path `GET /api/messages/:tripId/channels`, group history, and Inquiry DM as approved Traveler) | **Negative isolation (`403` for unapproved Crew Group Chat / Traveler-to-Traveler DM) and Socket.IO events are untested:** `server/index.js` runs `mongoose.connect()` (`server/index.js:329`) and `httpServer.listen()` (`server/index.js:362`) at module top level, preventing isolated Socket.IO unit tests without a live MongoDB instance or refactoring `server/index.js`. |
| **Rule 5:** Only approved Travelers can post/delete Reviews; Organisers cannot review their own Trip (`server/routes/reviews.js:64-91`, `server/routes/reviews.js:137-139`) | `tests/server/reviewsRoutes.test.mjs:40-97` (1–5 rating, 403 self-review, 403 unapproved, 201 approved), `tests/server/reviewsRoutes.test.mjs:99-120` (403/200 delete) | Fully tested across all positive and negative authorization branches. |
| **Rule 6:** Only Administrators can access `/api/admin/*` governance endpoints and cannot demote/delete themselves (`server/middleware/authMiddleware.js:30-38`, `server/routes/admin.js:14-142`) | *(Not yet covered by automated unit/route tests)* | Newly added `/api/admin/*` routes and `POST /api/auth/google` OAuth verification have no dedicated `.test.mjs` specs yet; verified by code inspection and manual testing only. |

---

4 of our 6 rules have dedicated automated unit/route assertions (Rules 1, 2, 3, and 5), Rule 4 has happy-path E2E coverage, and Rule 6 (`/api/admin/*`) + Google OAuth (`/api/auth/google`) currently have no dedicated automated tests.

Also note: `tests/helpers/nodemailerLoader.mjs` was updated so `"nodemailer"` always resolves to `tests/helpers/nodemailerStub.mjs` when registered, preventing `tests/server/contactRoutes.test.mjs` from attempting live Gmail SMTP connections during local test runs.

One test I would call weak is `tests/server/postmanCollection.test.mjs:364-379` for chat (`GET /api/messages/:tripId`), because `Message.find` is mocked to return `[]` (`tests/server/postmanCollection.test.mjs:295`) and only asserts `200` for an already-approved Traveler without testing `403` access denial or real MongoDB persistence/indexes.
