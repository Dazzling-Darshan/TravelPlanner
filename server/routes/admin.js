import express from "express";
import mongoose from "mongoose";
import User from "../models/User.js";
import Trip from "../models/Trip.js";
import Booking from "../models/Booking.js";
import Review from "../models/Review.js";
import Message from "../models/Message.js";
import Notification from "../models/Notification.js";
import { verifyAdmin } from "../middleware/authMiddleware.js";

const router = express.Router();

const isValidObjectId = (id) => Boolean(id && typeof id === "string" && /^[0-9a-fA-F]{24}$/.test(id));

// All routes in /api/admin require admin privileges
router.use(verifyAdmin);

// GET /api/admin/overview - Platform-wide metrics
router.get("/overview", async (req, res) => {
    try {
        const [
            totalUsers,
            totalOrganisers,
            totalTrips,
            publicTrips,
            totalBookings,
            pendingBookings,
            approvedBookings,
            totalReviews,
            revenueAgg,
            recentUsers,
            recentBookings,
        ] = await Promise.all([
            User.countDocuments({ role: "user" }),
            User.countDocuments({ role: "organiser" }),
            Trip.countDocuments(),
            Trip.countDocuments({ isPublic: true }),
            Booking.countDocuments(),
            Booking.countDocuments({ status: "pending" }),
            Booking.countDocuments({ status: "approved" }),
            Review.countDocuments(),
            Booking.aggregate([
                { $match: { paymentStatus: "paid" } },
                { $group: { _id: null, total: { $sum: "$tokenAmount" } } },
            ]),
            User.find().select("-password").sort({ createdAt: -1 }).limit(5),
            Booking.find()
                .populate("userId", "username email")
                .populate("tripId", "destination")
                .sort({ createdAt: -1 })
                .limit(5),
        ]);

        res.json({
            stats: {
                totalUsers,
                totalOrganisers,
                totalTrips,
                publicTrips,
                totalBookings,
                pendingBookings,
                approvedBookings,
                totalReviews,
                totalTokenVolume: revenueAgg[0]?.total || 0,
            },
            recentUsers,
            recentBookings: recentBookings.filter((b) => b.tripId),
        });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// GET /api/admin/users - List all users
router.get("/users", async (req, res) => {
    try {
        const users = await User.find().select("-password").sort({ createdAt: -1 });
        res.json(users);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// PUT /api/admin/users/:id - Update user role or verification status
router.put("/users/:id", async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidObjectId(id)) {
            return res.status(400).json({ message: "Invalid user ID format" });
        }

        const { role, isVerified } = req.body || {};
        const user = await User.findById(id).select("-password");
        if (!user) return res.status(404).json({ message: "User not found" });

        if (id === req.user.id.toString() && role && role !== "admin") {
            return res.status(400).json({ message: "You cannot demote your own admin account." });
        }

        if (role !== undefined) {
            if (!["user", "organiser", "admin"].includes(role)) {
                return res.status(400).json({ message: "Invalid role value" });
            }
            user.role = role;
        }
        if (isVerified !== undefined) {
            user.isVerified = Boolean(isVerified);
        }

        await user.save();
        res.json(user);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// DELETE /api/admin/users/:id - Delete a user and clean up related data
router.delete("/users/:id", async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidObjectId(id)) {
            return res.status(400).json({ message: "Invalid user ID format" });
        }
        if (id === req.user.id.toString()) {
            return res.status(400).json({ message: "You cannot delete your own admin account." });
        }

        const user = await User.findById(id);
        if (!user) return res.status(404).json({ message: "User not found" });

        const userTrips = await Trip.find({ userId: id }).select("_id");
        const tripIds = userTrips.map((t) => t._id);

        await Promise.all([
            User.findByIdAndDelete(id),
            Trip.deleteMany({ userId: id }),
            Booking.deleteMany({ $or: [{ userId: id }, { tripId: { $in: tripIds } }] }),
            Message.deleteMany({ $or: [{ userId: id }, { recipientId: id }, { tripId: { $in: tripIds } }] }),
            Review.deleteMany({ $or: [{ userId: id }, { organiserId: id }, { tripId: { $in: tripIds } }] }),
            Notification.deleteMany({ userId: id }),
        ]);

        res.json({ message: "User and associated records deleted.", deletedId: id });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// GET /api/admin/trips - List all trips with owner & approved count
router.get("/trips", async (req, res) => {
    try {
        const trips = await Trip.find()
            .populate("userId", "username email role")
            .sort({ createdAt: -1 })
            .lean();

        const tripIds = trips.map((t) => t._id);
        const approvedCounts = await Booking.aggregate([
            { $match: { tripId: { $in: tripIds }, status: "approved" } },
            { $group: { _id: "$tripId", count: { $sum: 1 } } },
        ]);
        const countMap = new Map(approvedCounts.map((c) => [c._id.toString(), c.count]));

        res.json(
            trips.map((t) => ({
                ...t,
                approvedCount: countMap.get(t._id.toString()) || 0,
            }))
        );
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// PUT /api/admin/trips/:id - Moderate trip visibility/status
router.put("/trips/:id", async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidObjectId(id)) {
            return res.status(400).json({ message: "Invalid trip ID format" });
        }

        const { isPublic, status, isBooked } = req.body || {};
        const trip = await Trip.findById(id);
        if (!trip) return res.status(404).json({ message: "Trip not found" });

        if (isPublic !== undefined) trip.isPublic = Boolean(isPublic);
        if (status !== undefined) {
            if (!["draft", "published", "cancelled", "approved"].includes(status)) {
                return res.status(400).json({ message: "Invalid trip status" });
            }
            trip.status = status;
        }
        if (isBooked !== undefined) trip.isBooked = Boolean(isBooked);

        await trip.save();
        const populated = await Trip.findById(id).populate("userId", "username email role");
        res.json(populated);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// DELETE /api/admin/trips/:id - Delete any trip with cascade cleanup
router.delete("/trips/:id", async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidObjectId(id)) {
            return res.status(400).json({ message: "Invalid trip ID format" });
        }

        const trip = await Trip.findById(id);
        if (!trip) return res.status(404).json({ message: "Trip not found" });

        const oid = new mongoose.Types.ObjectId(id);
        await Promise.all([
            Trip.findByIdAndDelete(id),
            Booking.deleteMany({ tripId: oid }),
            Message.deleteMany({ tripId: oid }),
            Review.deleteMany({ tripId: oid }),
            User.updateMany({}, { $pull: { favorites: id } }),
        ]);

        res.json({ message: "Trip and related data deleted.", deletedId: id });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// GET /api/admin/bookings - List all platform bookings
router.get("/bookings", async (req, res) => {
    try {
        const bookings = await Booking.find()
            .populate("userId", "username email")
            .populate("tripId", "destination price startDate")
            .sort({ createdAt: -1 });
        res.json(bookings);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// PUT /api/admin/bookings/:id - Moderate booking status (auto-refund on reject/revoke)
router.put("/bookings/:id", async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidObjectId(id)) {
            return res.status(400).json({ message: "Invalid booking ID format" });
        }

        const { status } = req.body || {};
        if (!["pending", "approved", "rejected", "revoked"].includes(status)) {
            return res.status(400).json({ message: "Invalid booking status" });
        }

        const booking = await Booking.findById(id);
        if (!booking) return res.status(404).json({ message: "Booking not found" });

        booking.status = status;
        if (status === "rejected" || status === "revoked") {
            if (booking.paymentStatus === "paid" || booking.tokenAmount > 0) {
                booking.paymentStatus = "refunded";
            }
        } else if (status === "approved") {
            booking.paymentStatus = "paid";
        }

        await booking.save();
        res.json(booking);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// GET /api/admin/reviews - List all reviews for moderation
router.get("/reviews", async (req, res) => {
    try {
        const reviews = await Review.find()
            .populate("userId", "username email")
            .populate("organiserId", "username")
            .populate("tripId", "destination")
            .sort({ createdAt: -1 });
        res.json(reviews);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// DELETE /api/admin/reviews/:id - Remove a review
router.delete("/reviews/:id", async (req, res) => {
    try {
        const { id } = req.params;
        if (!isValidObjectId(id)) {
            return res.status(400).json({ message: "Invalid review ID format" });
        }

        const deleted = await Review.findByIdAndDelete(id);
        if (!deleted) return res.status(404).json({ message: "Review not found" });

        res.json({ message: "Review removed.", deletedId: id });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

export default router;

