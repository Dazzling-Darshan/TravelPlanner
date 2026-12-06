import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
    loginSchema,
    registerSchema,
    profileSchema,
    changePasswordSchema,
    validateWithSchema,
} from "../../client/src/utils/authValidation.js";

describe("client/utils/authValidation", () => {
    it("validates a valid login payload and trims email", () => {
        const res = validateWithSchema(loginSchema, {
            email: "  traveler@example.com  ",
            password: "secret",
        });
        assert.equal(res.success, true);
        assert.equal(res.data.email, "traveler@example.com");
        assert.deepEqual(res.fieldErrors, {});
    });

    it("rejects invalid login fields with field-level messages", () => {
        const res = validateWithSchema(loginSchema, {
            email: "not-an-email",
            password: "123",
        });
        assert.equal(res.success, false);
        assert.equal(res.data, null);
        assert.equal(res.fieldErrors.email, "Please enter a valid email address");
        assert.equal(res.fieldErrors.password, "Password must be at least 5 characters");
    });

    it("enforces registerSchema username, password complexity, and role", () => {
        const valid = validateWithSchema(registerSchema, {
            username: "darshan_01",
            email: "darshan@example.com",
            password: "pass123",
            role: "organiser",
        });
        assert.equal(valid.success, true);

        const invalid = validateWithSchema(registerSchema, {
            username: "bad-name!",
            email: "bad",
            password: "onlyletters",
            role: "admin",
        });
        assert.equal(invalid.success, false);
        assert.match(invalid.fieldErrors.username, /letters, numbers, and underscores/);
        assert.match(invalid.fieldErrors.password, /at least one number/);
        assert.ok(invalid.fieldErrors.role);
    });

    it("allows empty phone in profileSchema and rejects malformed phone or oversized bio", () => {
        const emptyPhone = validateWithSchema(profileSchema, {
            username: "traveler_1",
            phone: "",
            bio: "Love exploring mountains.",
        });
        assert.equal(emptyPhone.success, true);

        const invalid = validateWithSchema(profileSchema, {
            username: "traveler_1",
            phone: "abc",
            bio: "x".repeat(301),
        });
        assert.equal(invalid.success, false);
        assert.equal(invalid.fieldErrors.phone, "Please enter a valid phone number");
        assert.equal(invalid.fieldErrors.bio, "Bio must be 300 characters or fewer");
    });

    it("rejects mismatched confirmPassword and reused currentPassword in changePasswordSchema", () => {
        const mismatch = validateWithSchema(changePasswordSchema, {
            currentPassword: "oldpass1",
            newPassword: "newpass1",
            confirmPassword: "different1",
        });
        assert.equal(mismatch.success, false);
        assert.equal(mismatch.fieldErrors.confirmPassword, "New passwords do not match");

        const same = validateWithSchema(changePasswordSchema, {
            currentPassword: "samepass1",
            newPassword: "samepass1",
            confirmPassword: "samepass1",
        });
        assert.equal(same.success, false);
        assert.equal(same.fieldErrors.newPassword, "New password must be different from current password");
    });
});
