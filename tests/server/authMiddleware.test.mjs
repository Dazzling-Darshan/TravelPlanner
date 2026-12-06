import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { verifyToken, verifyOrganiser } from "../../server/middleware/authMiddleware.js";

function createMockRes() {
    return {
        statusCode: 200,
        body: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(payload) {
            this.body = payload;
            return this;
        },
    };
}

describe("server/middleware/authMiddleware", () => {
    it("verifyToken rejects requests without an active session user (401)", () => {
        const req = { session: {} };
        const res = createMockRes();
        let calledNext = false;

        verifyToken(req, res, () => {
            calledNext = true;
        });

        assert.equal(calledNext, false);
        assert.equal(res.statusCode, 401);
        assert.equal(res.body.message, "Access Denied. Please log in.");
    });

    it("verifyToken attaches req.user from session and calls next()", () => {
        const sessionUser = { id: "507f1f77bcf86cd799439011", role: "user", isVerified: true };
        const req = { session: { user: sessionUser } };
        const res = createMockRes();
        let calledNext = false;

        verifyToken(req, res, () => {
            calledNext = true;
        });

        assert.equal(calledNext, true);
        assert.deepEqual(req.user, sessionUser);
    });

    it("verifyOrganiser rejects non-organiser users (403) and unauthenticated requests (401)", () => {
        const unauthRes = createMockRes();
        verifyOrganiser({ session: {} }, unauthRes, () => {});
        assert.equal(unauthRes.statusCode, 401);

        const travelerRes = createMockRes();
        let calledNext = false;
        verifyOrganiser(
            { session: { user: { id: "u1", role: "user" } } },
            travelerRes,
            () => {
                calledNext = true;
            }
        );
        assert.equal(calledNext, false);
        assert.equal(travelerRes.statusCode, 403);
        assert.equal(travelerRes.body.message, "Access Denied: Organiser only");
    });

    it("verifyOrganiser allows organiser role and calls next()", () => {
        const req = { session: { user: { id: "org1", role: "organiser" } } };
        const res = createMockRes();
        let calledNext = false;

        verifyOrganiser(req, res, () => {
            calledNext = true;
        });

        assert.equal(calledNext, true);
        assert.equal(req.user.role, "organiser");
    });
});
