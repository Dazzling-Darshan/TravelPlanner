import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getSpotInfo, getCountdownInfo } from "../../client/src/utils/tripAvailability.js";

function localDateOffset(daysOffset) {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + daysOffset);
    return d.toISOString();
}

describe("client/utils/tripAvailability", () => {
    it("calculates capacity, taken, spotsLeft, percentFilled, isLow, and isFull", () => {
        assert.deepEqual(getSpotInfo({ capacity: 10, approvedCount: 4 }), {
            capacity: 10,
            taken: 4,
            spotsLeft: 6,
            percentFilled: 40,
            isFull: false,
            isLow: false,
        });

        const low = getSpotInfo({ capacity: 12, approvedCount: 9 });
        assert.equal(low.spotsLeft, 3);
        assert.equal(low.isLow, true);
        assert.equal(low.isFull, false);

        const full = getSpotInfo({ capacity: 5 }, 7);
        assert.equal(full.spotsLeft, 0);
        assert.equal(full.percentFilled, 100);
        assert.equal(full.isFull, true);
        assert.equal(full.isLow, false);
    });

    it("defaults capacity to 10 and clamps invalid/negative values", () => {
        const info = getSpotInfo({ approvedCount: -3 });
        assert.equal(info.capacity, 10);
        assert.equal(info.taken, 0);
        assert.equal(info.spotsLeft, 10);
    });

    it("returns null for missing or invalid startDate", () => {
        assert.equal(getCountdownInfo(null), null);
        assert.equal(getCountdownInfo("not-a-date"), null);
    });

    it("returns accurate countdown states for upcoming, tomorrow, today, ongoing, and completed", () => {
        assert.deepEqual(getCountdownInfo(localDateOffset(5)), {
            label: "Starts in 5 days",
            state: "upcoming",
            days: 5,
        });
        assert.deepEqual(getCountdownInfo(localDateOffset(1)), {
            label: "Starts tomorrow",
            state: "soon",
            days: 1,
        });
        assert.deepEqual(getCountdownInfo(localDateOffset(0)), {
            label: "Starts today",
            state: "today",
            days: 0,
        });
        assert.equal(getCountdownInfo(localDateOffset(-2), localDateOffset(2)).state, "ongoing");
        assert.equal(getCountdownInfo(localDateOffset(-5), localDateOffset(-1)).state, "completed");
        assert.equal(getCountdownInfo(localDateOffset(-3)).state, "completed");
    });
});
