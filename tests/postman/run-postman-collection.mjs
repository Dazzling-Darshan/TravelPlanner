import fs from "node:fs";
import assert from "node:assert/strict";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

function flattenItems(items = [], prefix = []) {
    const requests = [];
    for (const entry of items) {
        if (Array.isArray(entry.item)) {
            requests.push(...flattenItems(entry.item, [...prefix, entry.name]));
        } else if (entry.request) {
            requests.push({ folder: prefix.join(" / "), ...entry });
        }
    }
    return requests;
}

function interpolate(str, vars) {
    if (typeof str !== "string") return str;
    return str.replace(/\{\{([^}]+)\}\}/g, (_, key) => {
        const val = vars.get(key.trim());
        return val !== undefined && val !== null ? String(val) : "";
    });
}

function createExpect(actual) {
    const api = {
        to: {
            eql(expected) {
                assert.deepEqual(actual, expected);
            },
            include(item) {
                if (Array.isArray(actual)) {
                    assert.ok(actual.includes(item), `Expected ${JSON.stringify(actual)} to include ${item}`);
                } else {
                    assert.ok(String(actual).includes(String(item)));
                }
            },
            be: {
                an(typeName) {
                    if (typeName === "array") assert.ok(Array.isArray(actual), `Expected array, got ${typeof actual}`);
                    else if (typeName === "object") assert.ok(actual && typeof actual === "object" && !Array.isArray(actual));
                },
                above(n) {
                    assert.ok(Number(actual) > n, `Expected ${actual} > ${n}`);
                },
                at: {
                    least(n) {
                        assert.ok(Number(actual) >= n, `Expected ${actual} >= ${n}`);
                    },
                },
                get undefined() {
                    assert.equal(actual, undefined);
                    return true;
                },
            },
        },
    };
    return api;
}

export async function runPostmanCollection({ collectionPath, environmentPath, baseUrlOverride } = {}) {
    const collection = JSON.parse(fs.readFileSync(collectionPath, "utf8"));
    const vars = new Map();

    for (const v of collection.variable || []) {
        vars.set(v.key, v.value);
    }
    if (environmentPath && fs.existsSync(environmentPath)) {
        const env = JSON.parse(fs.readFileSync(environmentPath, "utf8"));
        for (const v of env.values || []) {
            if (v.enabled !== false) vars.set(v.key, v.value);
        }
    }
    if (baseUrlOverride) {
        vars.set("baseUrl", baseUrlOverride);
    }

    const cookies = new Map();
    const items = flattenItems(collection.item);
    const results = [];

    for (const item of items) {
        const rawUrl = typeof item.request.url === "string" ? item.request.url : item.request.url?.raw || "";
        const url = interpolate(rawUrl, vars);
        const headers = {};
        for (const h of item.request.header || []) {
            if (!h.disabled) headers[h.key] = interpolate(h.value, vars);
        }
        if (cookies.size > 0) {
            headers.cookie = Array.from(cookies.entries())
                .map(([k, v]) => `${k}=${v}`)
                .join("; ");
        }

        const body =
            item.request.body?.mode === "raw" && item.request.body.raw
                ? interpolate(item.request.body.raw, vars)
                : undefined;

        const res = await fetch(url, {
            method: item.request.method || "GET",
            headers,
            body,
        });

        const setCookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie() : [];
        for (const sc of setCookies) {
            const [pair] = sc.split(";");
            const eqIdx = pair.indexOf("=");
            if (eqIdx > 0) {
                const name = pair.slice(0, eqIdx).trim();
                const val = pair.slice(eqIdx + 1).trim();
                if (val === "" || /Expires=Thu, 01 Jan 1970/i.test(sc)) {
                    cookies.delete(name);
                } else {
                    cookies.set(name, val);
                }
            }
        }

        const text = await res.text();
        let parsedJson = null;
        try {
            parsedJson = text ? JSON.parse(text) : null;
        } catch {
            parsedJson = null;
        }

        const testAssertions = [];
        const pm = {
            environment: {
                get: (k) => vars.get(k),
                set: (k, v) => vars.set(k, v),
            },
            response: {
                code: res.status,
                json: () => parsedJson,
                text: () => text,
                to: {
                    have: {
                        status(expected) {
                            assert.equal(res.status, expected, `${item.name}: expected ${expected}, got ${res.status} (${text})`);
                        },
                    },
                },
            },
            expect: createExpect,
            test(label, fn) {
                try {
                    fn();
                    testAssertions.push({ label, passed: true });
                } catch (err) {
                    testAssertions.push({ label, passed: false, error: err.message });
                }
            },
        };

        for (const ev of item.event || []) {
            if (ev.listen === "test" && Array.isArray(ev.script?.exec)) {
                const code = ev.script.exec.join("\n");
                vm.runInNewContext(code, { pm, console });
            }
        }

        const failed = testAssertions.filter((t) => !t.passed);
        results.push({
            folder: item.folder,
            name: item.name,
            method: item.request.method,
            url,
            status: res.status,
            assertions: testAssertions,
            passed: failed.length === 0,
        });
    }

    return {
        totalRequests: results.length,
        passedRequests: results.filter((r) => r.passed).length,
        failedRequests: results.filter((r) => !r.passed),
        results,
    };
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isCli) {
    const dir = path.dirname(fileURLToPath(import.meta.url));
    const summary = await runPostmanCollection({
        collectionPath: path.join(dir, "TravelPlanner.postman_collection.json"),
        environmentPath: path.join(dir, "TravelPlanner.postman_environment.json"),
        baseUrlOverride: process.env.POSTMAN_BASE_URL,
    });

    for (const r of summary.results) {
        const icon = r.passed ? "PASS" : "FAIL";
        console.log(`[${icon}] ${r.method} ${r.url} (${r.status}) - ${r.name}`);
        for (const a of r.assertions) {
            if (!a.passed) console.error(`   x ${a.label}: ${a.error}`);
        }
    }
    console.log(`\nPostman Run Complete: ${summary.passedRequests}/${summary.totalRequests} requests passed.`);
    if (summary.failedRequests.length > 0) process.exit(1);
}
