import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { startTestServer } from "../helpers/httpApp.mjs";

register("../helpers/nodemailerLoader.mjs", import.meta.url);

const { default: contactRouter } = await import("../../server/routes/contact.js");
const { default: nodemailer } = await import("nodemailer");

describe("server/routes/contact", () => {
    it("POST /api/contact validates required fields and email format", async (t) => {
        const srv = await startTestServer({ mountPath: "/api/contact", router: contactRouter });
        t.after(() => srv.close());

        const missing = await srv.request("/api/contact", {
            method: "POST",
            body: { name: "Alex", email: "", message: "Hello" },
        });
        assert.equal(missing.status, 400);

        const badEmail = await srv.request("/api/contact", {
            method: "POST",
            body: { name: "Alex", email: "not-an-email", message: "Hello" },
        });
        assert.equal(badEmail.status, 400);
    });

    it("POST /api/contact returns 503 when email credentials are not configured", async (t) => {
        const prev = {
            SMTP_USER: process.env.SMTP_USER,
            SMTP_PASS: process.env.SMTP_PASS,
            EMAIL_USER: process.env.EMAIL_USER,
            EMAIL_PASS: process.env.EMAIL_PASS,
        };
        delete process.env.SMTP_USER;
        delete process.env.SMTP_PASS;
        delete process.env.EMAIL_USER;
        delete process.env.EMAIL_PASS;
        t.after(() => Object.assign(process.env, prev));

        const srv = await startTestServer({ mountPath: "/api/contact", router: contactRouter });
        t.after(() => srv.close());

        const res = await srv.request("/api/contact", {
            method: "POST",
            body: { name: "Alex", email: "alex@example.com", message: "Need help" },
        });
        assert.equal(res.status, 503);
    });

    it("POST /api/contact escapes HTML and sends mail via nodemailer transporter", async (t) => {
        const prev = {
            EMAIL_USER: process.env.EMAIL_USER,
            EMAIL_PASS: process.env.EMAIL_PASS,
        };
        process.env.EMAIL_USER = "support@travelaround.test";
        process.env.EMAIL_PASS = "secret";
        t.after(() => {
            if (prev.EMAIL_USER === undefined) delete process.env.EMAIL_USER;
            else process.env.EMAIL_USER = prev.EMAIL_USER;
            if (prev.EMAIL_PASS === undefined) delete process.env.EMAIL_PASS;
            else process.env.EMAIL_PASS = prev.EMAIL_PASS;
        });

        let sentMail = null;
        t.mock.method(nodemailer, "createTransport", () => ({
            async sendMail(payload) {
                sentMail = payload;
                return { messageId: "mock-1" };
            },
        }));

        const srv = await startTestServer({ mountPath: "/api/contact", router: contactRouter });
        t.after(() => srv.close());

        const res = await srv.request("/api/contact", {
            method: "POST",
            body: {
                name: "<script>Alex</script>",
                email: "alex@example.com",
                message: "Question about Goa <trip>",
            },
        });
        assert.equal(res.status, 200);
        assert.ok(sentMail);
        assert.equal(sentMail.replyTo, "alex@example.com");
        assert.match(sentMail.html, /&lt;script&gt;Alex&lt;\/script&gt;/);
        assert.match(sentMail.html, /Goa &lt;trip&gt;/);
    });
});
