import { describe, it } from "node:test";
import assert from "node:assert/strict";
import tripsRouter from "../../server/routes/trips.js";
import Trip from "../../server/models/Trip.js";
import User from "../../server/models/User.js";
import Booking from "../../server/models/Booking.js";
import Message from "../../server/models/Message.js";
import Notification from "../../server/models/Notification.js";
import Review from "../../server/models/Review.js";
import { startTestServer } from "../helpers/httpApp.mjs";
import { mockQuery } from "../helpers/mongooseQuery.mjs";

const ORGANISER_ID = "507f1f77bcf86cd799439011";
const TRAVELER_ID = "507f1f77bcf86cd799439022";
const TRIP_ID = "507f1f77bcf86cd799439033";

describe("server/routes/trips", () => {
    it("POST /api/trips enforces private-only personal trips for normal travelers and allows public trips for organisers", async (t) => {
        let savedPayloads = [];
        t.mock.method(Trip.prototype, "save", async function () {
            const obj = this.toObject();
            savedPayloads.push(obj);
            return obj;
        });

        t.mock.method(User, "findById", async (id) => ({
            _id: id,
            role: id === ORGANISER_ID ? "organiser" : "user",
        }));

        const srv = await startTestServer({
            mountPath: "/api/trips",
            router: tripsRouter,
            sessionUser: { id: TRAVELER_ID, role: "user" },
        });
        t.after(() => srv.close());

        const travelerRes = await srv.request("/api/trips", {
            method: "POST",
            body: {
                destination: "Goa",
                tripData: { itinerary: [] },
                isPublic: true,
                capacity: 25,
                price: 15000,
                tokenAmount: 2000,
            },
        });
        assert.equal(travelerRes.status, 201);
        assert.equal(savedPayloads[0].isPublic, false);
        assert.equal(savedPayloads[0].capacity, 1);
        assert.equal(savedPayloads[0].price, 0);
        assert.equal(savedPayloads[0].tokenAmount, 0);

        srv.setSessionUser({ id: ORGANISER_ID, role: "organiser" });
        const orgRes = await srv.request("/api/trips", {
            method: "POST",
            body: {
                destination: "Ladakh",
                tripData: { itinerary: [] },
                isPublic: true,
                capacity: 12,
                price: 25000,
            },
        });
        assert.equal(orgRes.status, 201);
        assert.equal(savedPayloads[1].isPublic, true);
        assert.equal(savedPayloads[1].capacity, 12);
        assert.equal(savedPayloads[1].price, 25000);
    });

    it("GET /api/trips enriches public organiser trips with approvedCount and organiserRating", async (t) => {
        t.mock.method(User, "find", () => mockQuery([{ _id: ORGANISER_ID }]));
        t.mock.method(Trip, "find", () =>
            mockQuery([
                {
                    _id: TRIP_ID,
                    destination: "Spiti Valley",
                    userId: { _id: ORGANISER_ID, username: "alpine_org", role: "organiser" },
                    isPublic: true,
                    status: "approved",
                },
            ])
        );
        t.mock.method(Booking, "aggregate", async () => [{ _id: TRIP_ID, count: 4 }]);
        t.mock.method(Review, "aggregate", async () => [{ _id: ORGANISER_ID, avg: 4.666, count: 3 }]);

        const srv = await startTestServer({ mountPath: "/api/trips", router: tripsRouter });
        t.after(() => srv.close());

        const res = await srv.request("/api/trips");
        assert.equal(res.status, 200);
        assert.equal(res.body.length, 1);
        assert.equal(res.body[0].approvedCount, 4);
        assert.deepEqual(res.body[0].organiserRating, { avg: 4.7, count: 3 });
    });

    it("GET /api/trips/:id validates ObjectId and protects private trips", async (t) => {
        const srv = await startTestServer({ mountPath: "/api/trips", router: tripsRouter });
        t.after(() => srv.close());

        const badId = await srv.request("/api/trips/bad-id");
        assert.equal(badId.status, 400);

        const privateTrip = {
            _id: TRIP_ID,
            destination: "Private Retreat",
            isPublic: false,
            userId: { _id: TRAVELER_ID, role: "user" },
            toObject() {
                return { _id: this._id, destination: this.destination, isPublic: this.isPublic };
            },
        };
        t.mock.method(Trip, "findById", () => mockQuery(privateTrip));

        const unauth = await srv.request(`/api/trips/${TRIP_ID}`);
        assert.equal(unauth.status, 401);

        srv.setSessionUser({ id: ORGANISER_ID, role: "organiser" });
        t.mock.method(Booking, "findOne", async () => null);
        const forbidden = await srv.request(`/api/trips/${TRIP_ID}`);
        assert.equal(forbidden.status, 403);
    });

    it("DELETE /api/trips/:id blocks non-owners and cascades deletion for owner", async (t) => {
        t.mock.method(Trip, "findById", async () => ({
            _id: TRIP_ID,
            userId: ORGANISER_ID,
        }));
        t.mock.method(Trip, "findByIdAndDelete", async () => ({ _id: TRIP_ID }));
        t.mock.method(Booking, "deleteMany", async () => ({ deletedCount: 2 }));
        t.mock.method(Message, "deleteMany", async () => ({ deletedCount: 5 }));
        t.mock.method(Notification, "deleteMany", async () => ({ deletedCount: 1 }));
        t.mock.method(User, "updateMany", async () => ({ modifiedCount: 1 }));

        const srv = await startTestServer({
            mountPath: "/api/trips",
            router: tripsRouter,
            sessionUser: { id: TRAVELER_ID, role: "user" },
        });
        t.after(() => srv.close());

        const forbidden = await srv.request(`/api/trips/${TRIP_ID}`, { method: "DELETE" });
        assert.equal(forbidden.status, 403);

        srv.setSessionUser({ id: ORGANISER_ID, role: "organiser" });
        const deleted = await srv.request(`/api/trips/${TRIP_ID}`, { method: "DELETE" });
        assert.equal(deleted.status, 200);
        assert.equal(deleted.body.deletedId, TRIP_ID);
        assert.equal(deleted.body.bookingsRemoved, 2);
    });
});
