import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    FALLBACK_TRIP_IMAGE,
    LOCAL_FALLBACK_IMAGE,
    getTripThumbnail,
    handleThumbnailError,
} from "../../client/src/utils/tripImage.js";

describe("client/utils/tripImage", () => {
    it("resolves thumbnail priority order and rejects non-URL strings", () => {
        const trip = {
            tripData: {
                locationInfo: { photoUrl: "https://example.com/location.jpg" },
                hotels: [{ imageUrl: "https://example.com/hotel.jpg" }],
            },
            selectedHotel: { imageUrl: "/hotels/modern.png" },
        };

        assert.equal(getTripThumbnail(trip, "https://example.com/preferred.jpg"), "https://example.com/preferred.jpg");
        assert.equal(getTripThumbnail(trip, "invalid-url"), "https://example.com/location.jpg");
        assert.equal(
            getTripThumbnail({ tripData: { hotels: [{ imageUrl: "https://example.com/hotel.jpg" }] } }),
            "https://example.com/hotel.jpg"
        );
        assert.equal(getTripThumbnail({ selectedHotel: { imageUrl: "/hotels/modern.png" } }), "/hotels/modern.png");
        assert.equal(getTripThumbnail({}), FALLBACK_TRIP_IMAGE);
    });

    it("steps through hotel -> unsplash -> local fallback on image error without looping", () => {
        const trip = {
            tripData: { hotels: [{ imageUrl: "https://example.com/hotel.jpg" }] },
        };
        const img = {
            src: "https://example.com/broken.jpg",
            dataset: {},
            onerror: () => {},
        };
        const event = { currentTarget: img };

        handleThumbnailError(event, trip);
        assert.equal(img.src, "https://example.com/hotel.jpg");
        assert.equal(img.dataset.fallbackStep, "1");

        handleThumbnailError(event, trip);
        assert.equal(img.src, FALLBACK_TRIP_IMAGE);
        assert.equal(img.dataset.fallbackStep, "2");

        handleThumbnailError(event, trip);
        assert.equal(img.src, LOCAL_FALLBACK_IMAGE);
        assert.equal(img.onerror, null);
    });
});
