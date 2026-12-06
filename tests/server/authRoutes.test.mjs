import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import authRouter from "../../server/routes/auth.js";
import User from "../../server/models/User.js";
import { startTestServer } from "../helpers/httpApp.mjs";
import { mockQuery } from "../helpers/mongooseQuery.mjs";

const serverRequire = createRequire(new URL("../../server/package.json", import.meta.url));
const bcrypt = serverRequire("bcryptjs");

describe("server/routes/auth", () => {
    it("GET /api/auth/me returns 401 when unauthenticated and 200 with user profile when authenticated", async (t) => {
        const srv = await startTestServer({ mountPath: "/api/auth", router: authRouter });
        t.after(() => srv.close());

        const unauth = await srv.request("/api/auth/me");
        assert.equal(unauth.status, 401);

        const userId = "507f1f77bcf86cd799439011";
        t.mock.method(User, "findById", () =>
            mockQuery({
                _id: userId,
                username: "darshan",
                email: "darshan@example.com",
                role: "organiser",
                isVerified: true,
                bio: "Guide",
                phone: "9999999999",
                avatar: "",
            })
        );
        srv.setSessionUser({ id: userId, role: "organiser", isVerified: true });

        const authed = await srv.request("/api/auth/me");
        assert.equal(authed.status, 200);
        assert.equal(authed.body.user.username, "darshan");
        assert.equal(authed.body.user.password, undefined);
    });

    it("POST /api/auth/register validates required fields, duplicate emails, and creates new user", async (t) => {
        const srv = await startTestServer({ mountPath: "/api/auth", router: authRouter });
        t.after(() => srv.close());

        const missing = await srv.request("/api/auth/register", {
            method: "POST",
            body: { email: "only@example.com" },
        });
        assert.equal(missing.status, 400);

        t.mock.method(User, "findOne", async (query) => {
            if (query.email === "taken@example.com") return { _id: "existing" };
            return null;
        });

        const dup = await srv.request("/api/auth/register", {
            method: "POST",
            body: { username: "newuser", email: "taken@example.com", password: "Password1" },
        });
        assert.equal(dup.status, 400);
        assert.equal(dup.body.message, "Email already registered");

        t.mock.method(User.prototype, "save", async function () {
            return { _id: "507f1f77bcf86cd799439012", username: this.username, email: this.email };
        });

        const created = await srv.request("/api/auth/register", {
            method: "POST",
            body: { username: "freshuser", email: "fresh@example.com", password: "Password1", role: "user" },
        });
        assert.equal(created.status, 201);
        assert.match(created.body.message, /registered successfully/i);
    });

    it("POST /api/auth/login verifies password and POST /api/auth/logout clears session", async (t) => {
        const hashedPassword = await bcrypt.hash("CorrectPass1", 4);
        const userId = "507f1f77bcf86cd799439013";

        t.mock.method(User, "findOne", async ({ email }) => {
            if (email === "user@example.com") {
                return {
                    _id: userId,
                    username: "traveler",
                    email: "user@example.com",
                    password: hashedPassword,
                    role: "user",
                    isVerified: true,
                };
            }
            return null;
        });

        const srv = await startTestServer({ mountPath: "/api/auth", router: authRouter });
        t.after(() => srv.close());

        const wrongPass = await srv.request("/api/auth/login", {
            method: "POST",
            body: { email: "user@example.com", password: "WrongPassword" },
        });
        assert.equal(wrongPass.status, 400);
        assert.equal(wrongPass.body.message, "Invalid credentials");

        const ok = await srv.request("/api/auth/login", {
            method: "POST",
            body: { email: "USER@example.com", password: "CorrectPass1" },
        });
        assert.equal(ok.status, 200);
        assert.equal(ok.body.user.username, "traveler");

        const logout = await srv.request("/api/auth/logout", { method: "POST" });
        assert.equal(logout.status, 200);
        assert.equal(logout.body.message, "Logout successful");
    });
});
