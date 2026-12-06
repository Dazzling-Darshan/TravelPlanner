import express from "express";
import nodemailer from "nodemailer";

const router = express.Router();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const createTransporter = () => {
    const user = process.env.SMTP_USER || process.env.EMAIL_USER;
    const pass = process.env.SMTP_PASS || process.env.EMAIL_PASS;

    if (!user || !pass) {
        return null;
    }

    if (process.env.SMTP_HOST) {
        const port = Number(process.env.SMTP_PORT) || 587;
        return nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port,
            secure: process.env.SMTP_SECURE === "true" || port === 465,
            auth: { user, pass },
        });
    }

    return nodemailer.createTransport({
        service: process.env.EMAIL_SERVICE || "gmail",
        auth: { user, pass },
    });
};

// POST /api/contact - Send contact form submission via email (no DB storage)
router.post("/", async (req, res) => {
    try {
        const { name, email, message } = req.body || {};

        const trimmedName = String(name || "").trim();
        const trimmedEmail = String(email || "").trim();
        const trimmedMessage = String(message || "").trim();

        if (!trimmedName || !trimmedEmail || !trimmedMessage) {
            return res.status(400).json({ message: "Please fill in your name, email, and message." });
        }

        if (!EMAIL_REGEX.test(trimmedEmail)) {
            return res.status(400).json({ message: "Please enter a valid email address." });
        }

        const transporter = createTransporter();
        if (!transporter) {
            console.error("[CONTACT] Email credentials (SMTP_USER/SMTP_PASS or EMAIL_USER/EMAIL_PASS) are not configured.");
            return res.status(503).json({
                message: "Email service is not configured yet. Please contact support directly."
            });
        }

        const senderAddress = process.env.SMTP_USER || process.env.EMAIL_USER;
        const receiverAddress = process.env.CONTACT_RECEIVER_EMAIL || senderAddress;

        const escapeHtml = (str) =>
            str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

        await transporter.sendMail({
            from: `"Travel Around Contact" <${senderAddress}>`,
            to: receiverAddress,
            replyTo: trimmedEmail,
            subject: `New Contact Message from ${trimmedName}`,
            text: `Name: ${trimmedName}\nEmail: ${trimmedEmail}\n\nMessage:\n${trimmedMessage}`,
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #0a0a0a; color: #ffffff; padding: 24px; border-radius: 12px; border: 1px solid #222;">
                    <h2 style="margin-top: 0; color: #ffffff;">New Contact Form Message</h2>
                    <p style="color: #aaa; margin: 8px 0;"><strong>Name:</strong> ${escapeHtml(trimmedName)}</p>
                    <p style="color: #aaa; margin: 8px 0;"><strong>Email:</strong> ${escapeHtml(trimmedEmail)}</p>
                    <hr style="border: none; border-top: 1px solid #222; margin: 16px 0;" />
                    <p style="color: #eee; white-space: pre-wrap; line-height: 1.6;">${escapeHtml(trimmedMessage)}</p>
                </div>
            `,
        });

        res.status(200).json({ message: "Message sent successfully! We'll get back to you soon." });
    } catch (err) {
        console.error("[CONTACT] Failed to send email:", err);
        res.status(500).json({ message: "Failed to send your message. Please try again later." });
    }
});

export default router;

