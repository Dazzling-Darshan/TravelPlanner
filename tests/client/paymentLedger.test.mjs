import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getPaymentLedger } from "../../client/src/utils/paymentLedger.js";

describe("client/utils/paymentLedger", () => {
    it("computes remaining balance for a fixed-price booking", () => {
        const ledger = getPaymentLedger(
            { tokenAmount: 2000, totalAmount: 15000, paymentStatus: "paid", balanceStatus: "unpaid", status: "approved" },
            { price: 15000 }
        );
        assert.deepEqual(ledger, {
            tokenPaid: 2000,
            totalPackage: 15000,
            isFixedPrice: true,
            remainingBalance: 13000,
            isRefunded: false,
            isBalancePaid: false,
        });
    });

    it("falls back to trip.price when booking.totalAmount is absent", () => {
        const ledger = getPaymentLedger({ tokenAmount: 1500, status: "pending" }, { price: 10000 });
        assert.equal(ledger.totalPackage, 10000);
        assert.equal(ledger.isFixedPrice, true);
        assert.equal(ledger.remainingBalance, 8500);
    });

    it("clamps remainingBalance to 0 and marks isBalancePaid when token covers total", () => {
        const ledger = getPaymentLedger({ tokenAmount: 6000, totalAmount: 5000 }, {});
        assert.equal(ledger.remainingBalance, 0);
        assert.equal(ledger.isBalancePaid, true);
    });

    it("detects refunded state from paymentStatus or rejected/revoked status", () => {
        assert.equal(getPaymentLedger({ paymentStatus: "refunded" }).isRefunded, true);
        assert.equal(getPaymentLedger({ status: "rejected" }).isRefunded, true);
        assert.equal(getPaymentLedger({ status: "revoked" }).isRefunded, true);
        assert.equal(getPaymentLedger({ status: "approved", paymentStatus: "paid" }).isRefunded, false);
    });

    it("handles non-fixed-price trips cleanly", () => {
        const ledger = getPaymentLedger({ tokenAmount: 2000, balanceStatus: "not_applicable" }, { price: 0 });
        assert.deepEqual(ledger, {
            tokenPaid: 2000,
            totalPackage: 0,
            isFixedPrice: false,
            remainingBalance: 0,
            isRefunded: false,
            isBalancePaid: false,
        });
    });
});
