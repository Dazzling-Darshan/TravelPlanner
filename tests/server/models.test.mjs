import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import User from "../../server/models/User.js";
import Trip from "../../server/models/Trip.js";
import Booking from "../../server/models/Booking.js";
import Review from "../../server/models/Review.js";

const serverRequire = createRequire(new URL("../../server/package.json", import.meta.url));
const mongoose = serverRequire("mongoose");

describe("server/models schema validation", () => {
    it("User schema enforces required fields, valid roles, and defaults", () => {
        const validUser = new User({
            username: "darshan",
            email: "darshan@example.com",
            password: "hashedpassword",
        });
        assert.equal(validUser.validateSync(), undefined);
        assert.equal(validUser.role, "user");
        assert.equal(validUser.isVerified, false);

        const invalidRoleUser = new User({
            username: "bad",
            email: "bad@example.com",
            password: "pw",
            role: "superadmin",
        });
        const err = invalidRoleUser.validateSync();
        assert.ok(err?.errors?.role);
    });

    it("Trip schema applies expected defaults and validates status enum", () => {
        const trip = new Trip({
            userId: new mongoose.Types.ObjectId(),
            destination: "Manali, Himachal Pradesh",
            tripData: { itinerary: [] },
        });
        assert.equal(trip.validateSync(), undefined);
        assert.equal(trip.capacity, 10);
        assert.equal(trip.price, 0);
        assert.equal(trip.tokenAmount, 0);
        assert.equal(trip.isPublic, true);
        assert.equal(trip.status, "published");

        trip.status = "unknown";
        assert.ok(trip.validateSync()?.errors?.status);
    });

    it("Booking schema enforces paymentStatus, balanceStatus, and status enums", () => {
        const booking = new Booking({
            userId: new mongoose.Types.ObjectId(),
            destination: "Goa",
        });
        assert.equal(booking.validateSync(), undefined);
        assert.equal(booking.status, "pending");
        assert.equal(booking.paymentStatus, "paid");
        assert.equal(booking.balanceStatus, "unpaid");

        booking.status = "invalid";
        booking.paymentStatus = "charged";
        booking.balanceStatus = "partial";
        const err = booking.validateSync();
        assert.ok(err?.errors?.status);
        assert.ok(err?.errors?.paymentStatus);
        assert.ok(err?.errors?.balanceStatus);
    });

    it("Review schema enforces rating 1..5 and comment max length 600", () => {
        const review = new Review({
            tripId: new mongoose.Types.ObjectId(),
            organiserId: new mongoose.Types.ObjectId(),
            userId: new mongoose.Types.ObjectId(),
            rating: 5,
            comment: "  Amazing mountain trek!  ",
        });
        assert.equal(review.validateSync(), undefined);
        assert.equal(review.comment, "Amazing mountain trek!");

        const outOfRange = new Review({
            tripId: new mongoose.Types.ObjectId(),
            organiserId: new mongoose.Types.ObjectId(),
            userId: new mongoose.Types.ObjectId(),
            rating: 6,
            comment: "x".repeat(601),
        });
        const err = outOfRange.validateSync();
        assert.ok(err?.errors?.rating);
        assert.ok(err?.errors?.comment);
    });
});
