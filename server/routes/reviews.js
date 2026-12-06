import express from "express";
import mongoose from "mongoose";
import Review from "../models/Review.js";
import Trip from "../models/Trip.js";
import Booking from "../models/Booking.js";
import Notification from "../models/Notification.js";
import { verifyToken } from "../middleware/authMiddleware.js";

const router = express.Router();

const isValidObjectId = (id) => Boolean(id && typeof id === "string" && /^[0-9a-fA-F]{24}$/.test(id));

// GET /api/reviews/trip/:tripId - Get all reviews for a trip + organiser overall rating
router.get("/trip/:tripId", async (req, res) => {
    try {
        const { tripId } = req.params;
        if (!isValidObjectId(tripId)) {
            return res.status(400).json({ message: "Invalid trip ID format" });
        }

        const trip = await Trip.findById(tripId).select("userId");
        if (!trip) {
            return res.status(404).json({ message: "Trip not found" });
        }

        const reviews = await Review.find({ tripId })
            .populate("userId", "username avatar")
            .sort({ createdAt: -1 });

        const totalReviews = reviews.length;
        const averageRating = totalReviews > 0
            ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews).toFixed(1))
            : 0;

        // Also compute overall organiser rating across all their trips
        const organiserStats = await Review.aggregate([
            { $match: { organiserId: new mongoose.Types.ObjectId(trip.userId) } },
            { $group: { _id: null, avg: { $avg: "$rating" }, count: { $sum: 1 } } }
        ]);

        const organiserRating = organiserStats.length > 0
            ? { avg: Number(organiserStats[0].avg.toFixed(1)), count: organiserStats[0].count }
            : { avg: 0, count: 0 };

        res.json({
            reviews,
            averageRating,
            totalReviews,
            organiserRating
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/reviews/trip/:tripId - Create or update a verified traveler review
router.post("/trip/:tripId", verifyToken, async (req, res) => {
    try {
        const { tripId } = req.params;
        if (!isValidObjectId(tripId)) {
            return res.status(400).json({ message: "Invalid trip ID format" });
        }

        const numericRating = Number(req.body?.rating);
        const trimmedComment = String(req.body?.comment || "").trim();

        if (!numericRating || numericRating < 1 || numericRating > 5) {
            return res.status(400).json({ message: "Please select a rating between 1 and 5 stars." });
        }
        if (!trimmedComment) {
            return res.status(400).json({ message: "Please write a short review comment." });
        }

        const trip = await Trip.findById(tripId);
        if (!trip) {
            return res.status(404).json({ message: "Trip not found" });
        }

        const organiserId = trip.userId.toString();
        if (organiserId === req.user.id.toString()) {
            return res.status(403).json({ message: "Organisers cannot review their own trip." });
        }

        const isApprovedMember = await Booking.findOne({
            tripId,
            userId: req.user.id,
            status: "approved"
        });
        if (!isApprovedMember) {
            return res.status(403).json({ message: "Only approved travelers on this trip can leave a review." });
        }

        const existing = await Review.findOne({ tripId, userId: req.user.id });
        const review = await Review.findOneAndUpdate(
            { tripId, userId: req.user.id },
            {
                tripId,
                organiserId,
                userId: req.user.id,
                rating: numericRating,
                comment: trimmedComment
            },
            { new: true, upsert: true, runValidators: true }
        ).populate("userId", "username avatar");

        if (!existing) {
            const io = req.app.get("io");
            const notif = new Notification({
                userId: organiserId,
                type: "system",
                message: `${review.userId?.username || "A traveler"} rated your ${trip.destination} trip ${numericRating}/5 stars.`,
                link: `/view-trip/${tripId}`
            });
            await notif.save();
            if (io) io.to(`user_${organiserId}`).emit("notification_new", notif);
        }

        res.status(existing ? 200 : 201).json(review);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/reviews/:reviewId - Delete own review
router.delete("/:reviewId", verifyToken, async (req, res) => {
    try {
        const { reviewId } = req.params;
        if (!isValidObjectId(reviewId)) {
            return res.status(400).json({ message: "Invalid review ID format" });
        }

        const review = await Review.findById(reviewId);
        if (!review) {
            return res.status(404).json({ message: "Review not found" });
        }

        if (review.userId.toString() !== req.user.id.toString()) {
            return res.status(403).json({ message: "Unauthorized to delete this review." });
        }

        await Review.findByIdAndDelete(reviewId);
        res.json({ message: "Review deleted", deletedId: reviewId });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

export default router;

