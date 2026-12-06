import { describe, it } from "node:test";
import assert from "node:assert/strict";
import reviewsRouter from "../../server/routes/reviews.js";
import Review from "../../server/models/Review.js";
import Trip from "../../server/models/Trip.js";
import Booking from "../../server/models/Booking.js";
import Notification from "../../server/models/Notification.js";
import { createMockIo, startTestServer } from "../helpers/httpApp.mjs";
import { mockQuery } from "../helpers/mongooseQuery.mjs";

const ORGANISER_ID = "507f1f77bcf86cd799439011";
const TRAVELER_ID = "507f1f77bcf86cd799439022";
const TRIP_ID = "507f1f77bcf86cd799439033";
const REVIEW_ID = "507f1f77bcf86cd799439055";

describe("server/routes/reviews", () => {
    it("GET /api/reviews/trip/:tripId computes averageRating, totalReviews, and organiserRating", async (t) => {
        t.mock.method(Trip, "findById", () => mockQuery({ _id: TRIP_ID, userId: ORGANISER_ID }));
        t.mock.method(Review, "find", () =>
            mockQuery([
                { _id: "r1", rating: 5, comment: "Great" },
                { _id: "r2", rating: 4, comment: "Good" },
            ])
        );
        t.mock.method(Review, "aggregate", async () => [{ _id: null, avg: 4.5, count: 4 }]);

        const srv = await startTestServer({ mountPath: "/api/reviews", router: reviewsRouter });
        t.after(() => srv.close());

        const badId = await srv.request("/api/reviews/trip/bad-id");
        assert.equal(badId.status, 400);

        const res = await srv.request(`/api/reviews/trip/${TRIP_ID}`);
        assert.equal(res.status, 200);
        assert.equal(res.body.totalReviews, 2);
        assert.equal(res.body.averageRating, 4.5);
        assert.deepEqual(res.body.organiserRating, { avg: 4.5, count: 4 });
    });

    it("POST /api/reviews/trip/:tripId validates rating, blocks organiser self-review and unapproved users, and creates review for approved traveler", async (t) => {
        const io = createMockIo();
        t.mock.method(Trip, "findById", async () => ({
            _id: TRIP_ID,
            destination: "Kasol",
            userId: ORGANISER_ID,
        }));

        const srv = await startTestServer({
            mountPath: "/api/reviews",
            router: reviewsRouter,
            sessionUser: { id: ORGANISER_ID, role: "organiser" },
            io,
        });
        t.after(() => srv.close());

        const badRating = await srv.request(`/api/reviews/trip/${TRIP_ID}`, {
            method: "POST",
            body: { rating: 6, comment: "Too high" },
        });
        assert.equal(badRating.status, 400);

        const selfReview = await srv.request(`/api/reviews/trip/${TRIP_ID}`, {
            method: "POST",
            body: { rating: 5, comment: "My own trip!" },
        });
        assert.equal(selfReview.status, 403);

        srv.setSessionUser({ id: TRAVELER_ID, role: "user" });
        t.mock.method(Booking, "findOne", async () => null);
        const unapproved = await srv.request(`/api/reviews/trip/${TRIP_ID}`, {
            method: "POST",
            body: { rating: 5, comment: "Loved it!" },
        });
        assert.equal(unapproved.status, 403);

        t.mock.method(Booking, "findOne", async () => ({ _id: "b1", status: "approved" }));
        t.mock.method(Review, "findOne", async () => null);
        t.mock.method(Review, "findOneAndUpdate", () =>
            mockQuery({
                _id: REVIEW_ID,
                rating: 5,
                comment: "Unforgettable experience!",
                userId: { _id: TRAVELER_ID, username: "traveler1" },
            })
        );
        t.mock.method(Notification.prototype, "save", async function () {
            return this;
        });

        const created = await srv.request(`/api/reviews/trip/${TRIP_ID}`, {
            method: "POST",
            body: { rating: 5, comment: "  Unforgettable experience!  " },
        });
        assert.equal(created.status, 201);
        assert.equal(created.body.rating, 5);
        assert.equal(io.events.length, 1);
    });

    it("DELETE /api/reviews/:reviewId allows only review author to delete", async (t) => {
        t.mock.method(Review, "findById", async () => ({
            _id: REVIEW_ID,
            userId: TRAVELER_ID,
        }));
        t.mock.method(Review, "findByIdAndDelete", async () => ({ _id: REVIEW_ID }));

        const srv = await startTestServer({
            mountPath: "/api/reviews",
            router: reviewsRouter,
            sessionUser: { id: ORGANISER_ID, role: "organiser" },
        });
        t.after(() => srv.close());

        const forbidden = await srv.request(`/api/reviews/${REVIEW_ID}`, { method: "DELETE" });
        assert.equal(forbidden.status, 403);

        srv.setSessionUser({ id: TRAVELER_ID, role: "user" });
        const deleted = await srv.request(`/api/reviews/${REVIEW_ID}`, { method: "DELETE" });
        assert.equal(deleted.status, 200);
        assert.equal(deleted.body.deletedId, REVIEW_ID);
    });
});
