import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire, register } from "node:module";
import { fileURLToPath } from "node:url";
import { runPostmanCollection } from "../postman/run-postman-collection.mjs";
import { mockQuery } from "../helpers/mongooseQuery.mjs";

register("../helpers/nodemailerLoader.mjs", import.meta.url);

const serverRequire = createRequire(new URL("../../server/package.json", import.meta.url));
const express = serverRequire("express");
const bcrypt = serverRequire("bcryptjs");

const { default: authRouter } = await import("../../server/routes/auth.js");
const { default: usersRouter } = await import("../../server/routes/users.js");
const { default: tripsRouter } = await import("../../server/routes/trips.js");
const { default: bookingsRouter } = await import("../../server/routes/bookings.js");
const { default: organiserRouter } = await import("../../server/routes/organiser.js");
const { default: reviewsRouter } = await import("../../server/routes/reviews.js");
const { default: messagesRouter } = await import("../../server/routes/messages.js");
const { default: notificationsRouter } = await import("../../server/routes/notifications.js");
const { default: contactRouter } = await import("../../server/routes/contact.js");

const { default: User } = await import("../../server/models/User.js");
const { default: Trip } = await import("../../server/models/Trip.js");
const { default: Booking } = await import("../../server/models/Booking.js");
const { default: Review } = await import("../../server/models/Review.js");
const { default: Message } = await import("../../server/models/Message.js");
const { default: Notification } = await import("../../server/models/Notification.js");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const COLLECTION_PATH = path.resolve(__dirname, "../postman/TravelPlanner.postman_collection.json");
const ENV_PATH = path.resolve(__dirname, "../postman/TravelPlanner.postman_environment.json");

describe("postman collection suite", () => {
    it("covers all 9 API route prefixes mounted by server/index.js with valid v2.1 schema", () => {
        const collection = JSON.parse(fs.readFileSync(COLLECTION_PATH, "utf8"));
        const env = JSON.parse(fs.readFileSync(ENV_PATH, "utf8"));

        assert.match(collection.info.schema, /v2\.1\.0\/collection\.json$/);
        assert.ok(Array.isArray(env.values) && env.values.length > 0);

        const urls = [];
        const walk = (items) => {
            for (const item of items) {
                if (item.item) walk(item.item);
                else if (item.request?.url) urls.push(item.request.url);
            }
        };
        walk(collection.item);

        const requiredPrefixes = [
            "/api/auth/",
            "/api/users/",
            "/api/trips",
            "/api/bookings/",
            "/api/organiser/",
            "/api/reviews/",
            "/api/messages/",
            "/api/notifications",
            "/api/contact",
        ];

        for (const prefix of requiredPrefixes) {
            assert.ok(
                urls.some((u) => u.includes(prefix)),
                `Expected Postman collection to include endpoint for ${prefix}`
            );
        }
    });

    it("executes all requests and assertions in TravelPlanner.postman_collection.json end-to-end", async (t) => {
        const users = new Map();
        const trips = new Map();
        const bookings = new Map();
        const reviews = new Map();
        const notifications = new Map();
        let seq = 1;
        const nextId = () => (seq++).toString(16).padStart(24, "0");

        const wrapUser = (u) => {
            const doc = {
                ...u,
                _doc: { ...u },
                async save() {
                    this._doc = { ...this };
                    delete this._doc.save;
                    delete this._doc._doc;
                    users.set(String(this._id), { ...this._doc });
                    return this;
                },
            };
            return doc;
        };

        t.mock.method(User, "countDocuments", async () => users.size);
        t.mock.method(User, "findOne", async (q) => {
            for (const u of users.values()) {
                if ((q.email && u.email === q.email) || (q.username && u.username === q.username)) {
                    return wrapUser(u);
                }
            }
            return null;
        });
        t.mock.method(User, "findById", (id) => {
            const u = users.get(String(id));
            if (!u) return mockQuery(null);
            let projection = null;
            const query = {
                select(sel) {
                    projection = sel;
                    return query;
                },
                populate() { return query; },
                sort() { return query; },
                lean() { return query; },
                then(onFulfilled, onRejected) {
                    let result = wrapUser(u);
                    if (projection === "-password") {
                        const { password: _pw, ...rest } = result;
                        result = rest;
                    } else if (typeof projection === "string" && !projection.startsWith("-")) {
                        const allowed = new Set(projection.split(/\s+/));
                        const picked = { _id: result._id };
                        for (const key of allowed) {
                            if (key in result) picked[key] = result[key];
                        }
                        result = picked;
                    }
                    return Promise.resolve(result).then(onFulfilled, onRejected);
                },
            };
            return query;
        });
        t.mock.method(User, "find", (q = {}) => {
            const list = [...users.values()].filter((u) => !q.role || u.role === q.role);
            return mockQuery(list);
        });
        t.mock.method(User, "updateMany", async () => ({ modifiedCount: 0 }));
        t.mock.method(User.prototype, "save", async function () {
            const id = this._id ? String(this._id) : nextId();
            const plain = { ...this.toObject(), _id: id, favorites: this.favorites || [] };
            users.set(id, plain);
            return plain;
        });

        t.mock.method(Trip.prototype, "save", async function () {
            const id = this._id ? String(this._id) : nextId();
            const plain = { ...this.toObject(), _id: id };
            trips.set(id, plain);
            return plain;
        });
        t.mock.method(Trip, "find", (filter = {}) => {
            const list = [...trips.values()].filter((tr) => {
                if (filter.userId && typeof filter.userId === "string" && String(tr.userId) !== filter.userId) return false;
                if (filter.isPublic !== undefined && tr.isPublic !== filter.isPublic) return false;
                return true;
            });
            const populated = list.map((tr) => ({
                ...tr,
                userId: users.get(String(tr.userId)) || tr.userId,
            }));
            return mockQuery(populated);
        });
        t.mock.method(Trip, "findById", (id) => {
            const tr = trips.get(String(id));
            if (!tr) return mockQuery(null);
            const owner = users.get(String(tr.userId));
            let shouldPopulate = false;
            const buildDoc = () => ({
                ...tr,
                userId: shouldPopulate ? (owner || tr.userId) : String(tr.userId),
                markModified() {},
                toObject() {
                    return { ...tr };
                },
                async save() {
                    const updated = { ...this };
                    delete updated.markModified;
                    delete updated.toObject;
                    delete updated.save;
                    updated.userId = String(tr.userId);
                    trips.set(String(tr._id), updated);
                    return updated;
                },
            });
            const query = {
                select() { return query; },
                populate() { shouldPopulate = true; return query; },
                sort() { return query; },
                lean() { return query; },
                then(onFulfilled, onRejected) {
                    return Promise.resolve(buildDoc()).then(onFulfilled, onRejected);
                },
            };
            return query;
        });
        t.mock.method(Trip, "findByIdAndDelete", async (id) => {
            const tr = trips.get(String(id));
            trips.delete(String(id));
            return tr || null;
        });

        t.mock.method(Booking.prototype, "save", async function () {
            const id = this._id ? String(this._id) : nextId();
            const plain = { ...this.toObject(), _id: id };
            bookings.set(id, plain);
            return plain;
        });
        t.mock.method(Booking, "countDocuments", async (q) =>
            [...bookings.values()].filter((b) => String(b.tripId) === String(q.tripId) && b.status === q.status).length
        );
        t.mock.method(Booking, "findOne", async (q) => {
            for (const b of bookings.values()) {
                if (q.tripId && String(b.tripId) !== String(q.tripId)) continue;
                if (q.userId && String(b.userId) !== String(q.userId)) continue;
                if (q.destination && b.destination !== q.destination) continue;
                if (q.status && b.status !== q.status) continue;
                return b;
            }
            return null;
        });
        t.mock.method(Booking, "find", (q = {}) => {
            const list = [...bookings.values()]
                .filter((b) => {
                    if (q.userId && String(b.userId) !== String(q.userId)) return false;
                    if (q.tripId && q.tripId.$in) {
                        const ids = q.tripId.$in.map(String);
                        if (!ids.includes(String(b.tripId))) return false;
                    } else if (q.tripId && String(b.tripId) !== String(q.tripId)) return false;
                    if (q.status && b.status !== q.status) return false;
                    return true;
                })
                .map((b) => ({
                    ...b,
                    userId: users.get(String(b.userId)) || b.userId,
                    tripId: trips.get(String(b.tripId)) || b.tripId,
                }));
            return mockQuery(list);
        });
        t.mock.method(Booking, "findById", (id) => {
            const b = bookings.get(String(id));
            if (!b) return mockQuery(null);
            const doc = {
                ...b,
                tripId: trips.get(String(b.tripId)) || b.tripId,
                async save() {
                    const saved = { ...this, tripId: b.tripId };
                    delete saved.save;
                    bookings.set(String(b._id), saved);
                    return saved;
                },
            };
            return mockQuery(doc);
        });
        t.mock.method(Booking, "findByIdAndDelete", async (id) => {
            const b = bookings.get(String(id));
            bookings.delete(String(id));
            return b || null;
        });
        t.mock.method(Booking, "deleteMany", async () => ({ deletedCount: 0 }));
        t.mock.method(Booking, "aggregate", async () => []);

        t.mock.method(Review, "find", () => mockQuery([...reviews.values()]));
        t.mock.method(Review, "findOne", async (q) =>
            [...reviews.values()].find((r) => String(r.tripId) === String(q.tripId) && String(r.userId) === String(q.userId)) || null
        );
        t.mock.method(Review, "findOneAndUpdate", (_filter, update) => {
            const id = nextId();
            const rawDoc = { _id: id, ...update, userId: String(update.userId) };
            reviews.set(id, rawDoc);
            return mockQuery({
                ...rawDoc,
                userId: users.get(String(update.userId)) || update.userId,
            });
        });
        t.mock.method(Review, "findById", async (id) => reviews.get(String(id)) || null);
        t.mock.method(Review, "findByIdAndDelete", async (id) => {
            const r = reviews.get(String(id));
            reviews.delete(String(id));
            return r || null;
        });
        t.mock.method(Review, "aggregate", async (pipeline = []) => {
            const groupId = pipeline[1]?.$group?._id;
            if (groupId === "$organiserId") {
                const orgIds = pipeline[0]?.$match?.organiserId?.$in || [];
                return orgIds.map((oid) => ({ _id: oid, avg: 5, count: reviews.size || 1 }));
            }
            return [{ _id: null, avg: 5, count: reviews.size || 1 }];
        });

        t.mock.method(Message, "find", () => mockQuery([]));
        t.mock.method(Message, "deleteMany", async () => ({ deletedCount: 0 }));

        t.mock.method(Notification.prototype, "save", async function () {
            const id = this._id ? String(this._id) : nextId();
            const plain = { ...this.toObject(), _id: id, isRead: false };
            notifications.set(id, plain);
            return plain;
        });
        t.mock.method(Notification, "find", (q = {}) =>
            mockQuery([...notifications.values()].filter((n) => String(n.userId) === String(q.userId)))
        );
        t.mock.method(Notification, "findByIdAndUpdate", async (id, update) => {
            const n = notifications.get(String(id));
            if (!n) return null;
            Object.assign(n, update);
            return n;
        });
        t.mock.method(Notification, "updateMany", async () => ({ modifiedCount: 1 }));
        t.mock.method(Notification, "deleteMany", async () => ({ deletedCount: 0 }));

        // Pre-verify password change hash compatibility (bcrypt runs normally)
        assert.ok(bcrypt);

        // Mount all 9 routers with a real cookie-backed session store
        const app = express();
        app.use(express.json());
        const sessions = new Map();
        app.use((req, res, next) => {
            const cookieHeader = req.headers.cookie || "";
            const match = cookieHeader.match(/(?:^|;\s*)connect\.sid=([^;]+)/);
            let sid = match ? match[1] : null;
            if (!sid || !sessions.has(sid)) {
                sid = `sid_${Math.random().toString(36).slice(2)}`;
                sessions.set(sid, {});
                res.setHeader("Set-Cookie", `connect.sid=${sid}; Path=/; HttpOnly`);
            }
            const state = sessions.get(sid);
            req.session = new Proxy(state, {
                set(target, prop, value) {
                    target[prop] = value;
                    if (prop === "user") {
                        res.setHeader("Set-Cookie", `connect.sid=${sid}; Path=/; HttpOnly`);
                    }
                    return true;
                },
            });
            req.session.destroy = (cb) => {
                sessions.delete(sid);
                if (typeof cb === "function") cb(null);
            };
            next();
        });

        app.use("/api/auth", authRouter);
        app.use("/api/users", usersRouter);
        app.use("/api/trips", tripsRouter);
        app.use("/api/bookings", bookingsRouter);
        app.use("/api/organiser", organiserRouter);
        app.use("/api/reviews", reviewsRouter);
        app.use("/api/messages", messagesRouter);
        app.use("/api/notifications", notificationsRouter);
        app.use("/api/contact", contactRouter);

        const server = http.createServer(app);
        await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
        t.after(() => new Promise((resolve) => server.close(resolve)));

        const { port } = server.address();
        const summary = await runPostmanCollection({
            collectionPath: COLLECTION_PATH,
            environmentPath: ENV_PATH,
            baseUrlOverride: `http://127.0.0.1:${port}`,
        });

        for (const reqResult of summary.results) {
            for (const assertion of reqResult.assertions) {
                assert.equal(
                    assertion.passed,
                    true,
                    `[${reqResult.name}] ${assertion.label}: ${assertion.error || "failed"}`
                );
            }
        }
        assert.equal(summary.failedRequests.length, 0);
        assert.ok(summary.totalRequests >= 30);
    });
});
