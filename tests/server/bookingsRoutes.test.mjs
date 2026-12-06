import { describe, it } from "node:test";
import assert from "node:assert/strict";
import bookingsRouter from "../../server/routes/bookings.js";
import Booking from "../../server/models/Booking.js";
import Trip from "../../server/models/Trip.js";
import User from "../../server/models/User.js";
import Notification from "../../server/models/Notification.js";
import { createMockIo, startTestServer } from "../helpers/httpApp.mjs";
import { mockQuery } from "../helpers/mongooseQuery.mjs";

const ORGANISER_ID = "507f1f77bcf86cd799439011";
const TRAVELER_ID = "507f1f77bcf86cd799439022";
const TRIP_ID = "507f1f77bcf86cd799439033";
const BOOKING_ID = "507f1f77bcf86cd799439044";

describe("server/routes/bookings", () => {
    it("POST /api/bookings/join enforces trip privacy, ownership, and capacity rules", async (t) => {
        const srv = await startTestServer({
            mountPath: "/api/bookings",
            router: bookingsRouter,
            sessionUser: { id: TRAVELER_ID, role: "user" },
        });
        t.after(() => srv.close());

        const badId = await srv.request("/api/bookings/join", {
            method: "POST",
            body: { destination: "Goa", tripId: "invalid" },
        });
        assert.equal(badId.status, 400);

        t.mock.method(Trip, "findById", () =>
            mockQuery({
                _id: TRIP_ID,
                isPublic: false,
                userId: { _id: ORGANISER_ID, role: "organiser" },
            })
        );
        const privateRes = await srv.request("/api/bookings/join", {
            method: "POST",
            body: { destination: "Goa", tripId: TRIP_ID },
        });
        assert.equal(privateRes.status, 403);

        t.mock.method(Trip, "findById", () =>
            mockQuery({
                _id: TRIP_ID,
                isPublic: true,
                capacity: 2,
                userId: { _id: ORGANISER_ID, role: "organiser" },
            })
        );
        t.mock.method(Booking, "countDocuments", async () => 2);
        const fullRes = await srv.request("/api/bookings/join", {
            method: "POST",
            body: { destination: "Goa", tripId: TRIP_ID },
        });
        assert.equal(fullRes.status, 400);
        assert.match(fullRes.body.message, /full capacity/i);
    });

    it("POST /api/bookings/join computes smart 10% token, saves booking, and notifies organiser", async (t) => {
        const io = createMockIo();
        t.mock.method(Trip, "findById", () =>
            mockQuery({
                _id: TRIP_ID,
                isPublic: true,
                capacity: 10,
                price: 12300,
                tokenAmount: 0,
                userId: { _id: ORGANISER_ID, role: "organiser" },
            })
        );
        t.mock.method(Booking, "countDocuments", async () => 1);
        t.mock.method(Booking, "findOne", async () => null);
        t.mock.method(User, "findById", async () => ({
            _id: TRAVELER_ID,
            username: "rohit",
            email: "rohit@example.com",
        }));
        t.mock.method(Booking.prototype, "save", async function () {
            return this;
        });
        t.mock.method(Notification.prototype, "save", async function () {
            return this;
        });

        const srv = await startTestServer({
            mountPath: "/api/bookings",
            router: bookingsRouter,
            sessionUser: { id: TRAVELER_ID, role: "user" },
            io,
        });
        t.after(() => srv.close());

        const res = await srv.request("/api/bookings/join", {
            method: "POST",
            body: { destination: "Kerala", tripId: TRIP_ID },
        });

        assert.equal(res.status, 201);
        assert.equal(res.body.tokenAmount, 1250);
        assert.equal(res.body.totalAmount, 12300);
        assert.equal(res.body.balanceStatus, "unpaid");
        assert.equal(io.events.length, 1);
        assert.equal(io.events[0].room, `user_${ORGANISER_ID}`);
        assert.equal(io.events[0].event, "notification_new");
    });

    it("DELETE /api/bookings/:id rejects non-owners and deletes own booking", async (t) => {
        t.mock.method(Booking, "findById", async () => ({
            _id: BOOKING_ID,
            userId: TRAVELER_ID,
        }));
        t.mock.method(Booking, "findByIdAndDelete", async () => ({ _id: BOOKING_ID }));

        const srv = await startTestServer({
            mountPath: "/api/bookings",
            router: bookingsRouter,
            sessionUser: { id: ORGANISER_ID, role: "organiser" },
        });
        t.after(() => srv.close());

        const forbidden = await srv.request(`/api/bookings/${BOOKING_ID}`, { method: "DELETE" });
        assert.equal(forbidden.status, 403);

        srv.setSessionUser({ id: TRAVELER_ID, role: "user" });
        const ok = await srv.request(`/api/bookings/${BOOKING_ID}`, { method: "DELETE" });
        assert.equal(ok.status, 200);
        assert.equal(ok.body.message, "Booking cancelled successfully");
    });
});
