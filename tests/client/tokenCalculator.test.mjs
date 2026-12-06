import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calculateTokenAmount } from "../../client/src/utils/tokenCalculator.js";

describe("client/utils/tokenCalculator", () => {
    it("returns default standard token when trip is missing", () => {
        const res = calculateTokenAmount(null);
        assert.equal(res.amount, 2000);
        assert.equal(res.isOrganiserFixed, false);
    });

    it("prefers explicit custom tokenAmount set by organiser", () => {
        const res = calculateTokenAmount({ tokenAmount: 3500, price: 25000 });
        assert.equal(res.amount, 3500);
        assert.equal(res.isCustomToken, true);
        assert.equal(res.isOrganiserFixed, true);
        assert.match(res.detail, /25,000/);
    });

    it("calculates 10% rounded to nearest ₹50 with ₹500 minimum for fixed-price trips", () => {
        assert.equal(calculateTokenAmount({ price: 3000 }).amount, 500);
        assert.equal(calculateTokenAmount({ price: 12300 }).amount, 1250);
        assert.equal(calculateTokenAmount({ price: 12200 }).amount, 1200);
        assert.equal(calculateTokenAmount({ price: 20000 }).isOrganiserFixed, true);
    });

    it("uses budget tiers when no fixed price or custom token is set", () => {
        assert.equal(calculateTokenAmount({ budget: "Cheap" }).amount, 1000);
        assert.equal(calculateTokenAmount({ budget: "Budget Friendly" }).amount, 1000);
        assert.equal(calculateTokenAmount({ budget: "Luxury" }).amount, 5000);
        assert.equal(calculateTokenAmount({ budget: "Moderate" }).amount, 2000);
    });
});
