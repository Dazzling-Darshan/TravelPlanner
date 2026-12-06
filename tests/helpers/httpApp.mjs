import http from "node:http";
import { createRequire } from "node:module";

const serverRequire = createRequire(new URL("../../server/package.json", import.meta.url));
const express = serverRequire("express");

/**
 * Starts an ephemeral Express HTTP server mounting the given router(s)
 * with configurable in-memory session user and optional mock Socket.IO emitter.
 */
export async function startTestServer({ mountPath = "/", router, sessionUser = null, io = null } = {}) {
    const app = express();
    app.use(express.json());

    // Lightweight test session middleware mimicking express-session
    let currentSessionUser = sessionUser;
    app.use((req, _res, next) => {
        req.session = {
            user: currentSessionUser ? { ...currentSessionUser } : undefined,
            destroy(cb) {
                currentSessionUser = undefined;
                req.session.user = undefined;
                if (typeof cb === "function") cb(null);
            },
        };
        next();
    });

    if (io) {
        app.set("io", io);
    }

    app.use(mountPath, router);

    const server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    return {
        baseUrl,
        setSessionUser(user) {
            currentSessionUser = user;
        },
        getSessionUser() {
            return currentSessionUser;
        },
        async request(path, options = {}) {
            const { body, headers = {}, ...rest } = options;
            const res = await fetch(`${baseUrl}${path}`, {
                ...rest,
                headers: {
                    ...(body !== undefined ? { "content-type": "application/json" } : {}),
                    ...headers,
                },
                body: body !== undefined ? JSON.stringify(body) : undefined,
            });
            const text = await res.text();
            let json = null;
            try {
                json = text ? JSON.parse(text) : null;
            } catch {
                json = null;
            }
            return { status: res.status, headers: res.headers, body: json, text };
        },
        async close() {
            await new Promise((resolve, reject) =>
                server.close((err) => (err ? reject(err) : resolve()))
            );
        },
    };
}

/**
 * Creates a fake Socket.IO instance that records emitted events.
 */
export function createMockIo() {
    const events = [];
    return {
        events,
        to(room) {
            return {
                emit(event, payload) {
                    events.push({ room, event, payload });
                },
            };
        },
    };
}
