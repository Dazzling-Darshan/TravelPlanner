import { describe, it } from "node:test";
import assert from "node:assert/strict";
import organiserRouter from "../../server/routes/organiser.js";
import Trip from "../../server/models/Trip.js";
import Booking from "../../server/models/Booking.js";
import Notification from "../../server/models/Notification.js";
import { createMockIo, startTestServer } from "../helpers/httpApp.mjs";
import { mockQuery } from "../helpers/mongooseQuery.mjs";

const ORGANISER_ID = "507f1f77bcf86cd799439011";
const TRAVELER_ID = "507f1f77bcf86cd799439022";
const TRIP_ID = "507f1f77bcf86cd799439033";
const BOOKING_ID = "507f1f77bcf86cd799439044";

describe("server/routes/organiser", () => {
    it("GET /api/organiser/my-managed-trips enforces organiser role", async (t) => {
        t.mock.method(Trip, "find", () => mockQuery([{ _id: TRIP_ID, destination: "Coorg" }]));

        const srv = await startTestServer({
            mountPath: "/api/organiser",
            router: organiserRouter,
            sessionUser: { id: TRAVELER_ID, role: "user" },
        });
        t.after(() => srv.close());

        const denied = await srv.request("/api/organiser/my-managed-trips");
        assert.equal(denied.status, 403);

        srv.setSessionUser({ id: ORGANISER_ID, role: "organiser" });
        const allowed = await srv.request("/api/organiser/my-managed-trips");
        assert.equal(allowed.status, 200);
        assert.equal(allowed.body[0].destination, "Coorg");
    });

    it("PUT /api/organiser/requests/:id/validate enforces capacity on approval and refunds token on rejection", async (t) => {
        const io = createMockIo();
        const bookingRecord = {
            _id: BOOKING_ID,
            userId: TRAVELER_ID,
            destination: "Rishikesh",
            tokenAmount: 1500,
            paymentStatus: "paid",
            status: "pending",
            tripId: { _id: TRIP_ID, userId: ORGANISER_ID, capacity: 2 },
            async save() {
                return this;
            },
        };

        t.mock.method(Booking, "findById", () => mockQuery(bookingRecord));
        t.mock.method(Booking, "countDocuments", async () => 2);
        t.mock.method(Notification.prototype, "save", async function () {
            return this;
        });

        const srv = await startTestServer({
            mountPath: "/api/organiser",
            router: organiserRouter,
            sessionUser: { id: ORGANISER_ID, role: "organiser" },
            io,
        });
        t.after(() => srv.close());

        const overCapacity = await srv.request(`/api/organiser/requests/${BOOKING_ID}/validate`, {
            method: "PUT",
            body: { status: "approved" },
        });
        assert.equal(overCapacity.status, 400);
        assert.match(overCapacity.body.message, /capacity of 2/i);

        const rejected = await srv.request(`/api/organiser/requests/${BOOKING_ID}/validate`, {
            method: "PUT",
            body: { status: "rejected" },
        });
        assert.equal(rejected.status, 200);
        assert.equal(rejected.body.status, "rejected");
        assert.equal(rejected.body.paymentStatus, "refunded");
        assert.equal(io.events.length, 1);
        assert.match(io.events[0].payload.message, /refunded/i);
    });

    it("PUT /api/organiser/requests/:id/balance settles balance only for approved bookings", async (t) => {
        const bookingRecord = {
            _id: BOOKING_ID,
            userId: TRAVELER_ID,
            destination: "Andaman",
            status: "pending",
            balanceStatus: "unpaid",
            balancePaidAt: null,
            tripId: { _id: TRIP_ID, userId: ORGANISER_ID },
            async save() {
                return this;
            },
        };

        t.mock.method(Booking, "findById", () => mockQuery(bookingRecord));
        t.mock.method(Notification.prototype, "save", async function () {
            return this;
        });

        const srv = await startTestServer({
            mountPath: "/api/organiser",
            router: organiserRouter,
            sessionUser: { id: ORGANISER_ID, role: "organiser" },
        });
        t.after(() => srv.close());

        const notApproved = await srv.request(`/api/organiser/requests/${BOOKING_ID}/balance`, {
            method: "PUT",
            body: { balanceStatus: "paid" },
        });
        assert.equal(notApproved.status, 400);

        bookingRecord.status = "approved";
        const settled = await srv.request(`/api/organiser/requests/${BOOKING_ID}/balance`, {
            method: "PUT",
            body: { balanceStatus: "paid" },
        });
        assert.equal(settled.status, 200);
        assert.equal(settled.body.balanceStatus, "paid");
        assert.ok(settled.body.balancePaidAt);
    });
});
