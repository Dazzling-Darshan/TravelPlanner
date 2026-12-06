import express from "express";
import mongoose from "mongoose";
import Trip from "../models/Trip.js";
import User from "../models/User.js";
import Booking from "../models/Booking.js";
import Message from "../models/Message.js";
import Review from "../models/Review.js";
import Notification from "../models/Notification.js";
import { verifyToken } from "../middleware/authMiddleware.js";

const router = express.Router();



// CREATE TRIP
router.post("/", verifyToken, async (req, res) => {
    try {
        const { tripData, destination, duration, budget, capacity, price, tokenAmount, requestOrganiser, startDate, endDate } = req.body;

        // Fetch fresh user data to enforce role-based privacy rules
        const currentUser = await User.findById(req.user.id);
        const isOrganiser = currentUser?.role === "organiser";

        // Normal users (Travelers) are strictly private. Only organisers can have public trips.
        const isPublic = isOrganiser && (req.body.isPublic !== undefined ? Boolean(req.body.isPublic) : true);

        const newTrip = new Trip({
            userId: req.user.id,
            tripData,
            destination,
            duration,
            budget,
            capacity: isOrganiser ? (capacity || 10) : 1,
            price: isOrganiser ? (price || 0) : 0,
            tokenAmount: isOrganiser ? Math.max(0, Number(tokenAmount) || 0) : 0,
            status: "approved", // Auto-approve as Admin is removed
            isPublic: isPublic,
            requestOrganiser: isOrganiser ? (requestOrganiser || false) : false,
            startDate,
            endDate
        });

        const savedTrip = await newTrip.save();
        res.status(201).json(savedTrip);
    } catch (err) {
        console.error("[UPDATE_TRIP_ERROR]:", err);
        res.status(500).json({ message: err.message, error: err.message });
    }
});

// GET USER TRIPS
router.get("/user-trips", verifyToken, async (req, res) => {
    try {
        const trips = await Trip.find({ userId: req.user.id }).sort({ createdAt: -1 });
        res.status(200).json(trips);
    } catch (err) {
        console.error("[UPDATE_TRIP_ERROR]:", err);
        res.status(500).json({ message: err.message, error: err.message });
    }
});

// GET ALL APPROVED TRIPS (SEARCH/FILTER) - Public (Organiser Trips Only)
router.get("/", async (req, res) => {
    try {
        const { query, minDays, maxDays, budget } = req.query;

        // Strictly query trips created by organisers that are public and approved
        const organisers = await User.find({ role: "organiser" }).select("_id");
        const organiserIds = organisers.map(o => o._id);

        let filter = {
            isPublic: true,
            status: "approved",
            userId: { $in: organiserIds }
        };

        if (query) {
            filter.destination = { $regex: query, $options: "i" };
        }
        if (minDays || maxDays) {
            filter.duration = {};
            if (minDays) filter.duration.$gte = Number(minDays);
            if (maxDays) filter.duration.$lte = Number(maxDays);
        }
        if (budget) {
            filter.budget = budget;
        }

        const trips = await Trip.find(filter)
            .populate('userId', 'username avatar role')
            .sort({ createdAt: -1 })
            .lean();

        const tripIds = trips.map(t => t._id);
        const [approvedCounts, organiserRatings] = await Promise.all([
            Booking.aggregate([
                { $match: { tripId: { $in: tripIds }, status: "approved" } },
                { $group: { _id: "$tripId", count: { $sum: 1 } } }
            ]),
            Review.aggregate([
                { $match: { organiserId: { $in: organiserIds } } },
                { $group: { _id: "$organiserId", avg: { $avg: "$rating" }, count: { $sum: 1 } } }
            ])
        ]);

        const countMap = new Map(approvedCounts.map(item => [item._id.toString(), item.count]));
        const ratingMap = new Map(
            organiserRatings.map(item => [
                item._id.toString(),
                { avg: Number(item.avg.toFixed(1)), count: item.count }
            ])
        );

        const enrichedTrips = trips.map(t => {
            const ownerKey = (t.userId?._id || t.userId)?.toString();
            return {
                ...t,
                approvedCount: countMap.get(t._id.toString()) || 0,
                organiserRating: ratingMap.get(ownerKey) || { avg: 0, count: 0 }
            };
        });

        res.status(200).json(enrichedTrips);
    } catch (err) {
        console.error("[UPDATE_TRIP_ERROR]:", err);
        res.status(500).json({ message: err.message, error: err.message });
    }
});



// UPDATE TRIP (OWNER ONLY)
router.put("/:id", verifyToken, async (req, res) => {
    try {
        const { id } = req.params;
        if (!id || id.length < 24 || !/^[0-9a-fA-F]{24}$/.test(id)) {
            return res.status(400).json({ message: "Invalid trip ID format" });
        }

        const { destination, budget, duration, capacity, price, tokenAmount, status, terms, packageNotes, isBooked, isPublic, selectedHotel, startDate, endDate, itinerary, tripData } = req.body;

        const trip = await Trip.findById(id);
        if (!trip) return res.status(404).json({ message: "Trip not found" });

        // Security check
        if (trip.userId.toString() !== req.user.id) {
            return res.status(403).json({ message: "Unauthorized: You don't own this trip" });
        }

        const currentUser = await User.findById(req.user.id);
        const isOrganiser = currentUser?.role === 'organiser';

        // Update fields if provided
        if (destination) trip.destination = destination;
        if (budget) trip.budget = budget;
        if (duration) trip.duration = Number(duration);
        if (capacity && isOrganiser) trip.capacity = Number(capacity);
        if (price !== undefined && isOrganiser) trip.price = Number(price);
        if (tokenAmount !== undefined && isOrganiser) trip.tokenAmount = Math.max(0, Number(tokenAmount) || 0);
        if (status) trip.status = status;
        if (terms) trip.terms = terms;
        if (packageNotes) trip.packageNotes = packageNotes;
        if (isBooked !== undefined) trip.isBooked = isBooked;

        // Privacy rule: Only organisers can set a trip to public. Travelers' personal trips remain private.
        if (isPublic !== undefined) {
            trip.isPublic = isOrganiser ? Boolean(isPublic) : false;
        } else if (!isOrganiser) {
            trip.isPublic = false;
        }

        if (selectedHotel !== undefined) trip.selectedHotel = selectedHotel;
        if (startDate) trip.startDate = startDate;
        if (endDate) trip.endDate = endDate;

        // Update itinerary / tripData
        if (tripData) {
            trip.tripData = tripData;
            trip.markModified('tripData');
        } else if (itinerary) {
            trip.tripData = {
                ...(trip.tripData || {}),
                itinerary: itinerary
            };
            trip.markModified('tripData');
        }

        const updatedTrip = await trip.save();
        res.json(updatedTrip);
    } catch (err) {
        console.error("[UPDATE_TRIP_ERROR]:", err);
        res.status(500).json({ message: err.message, error: err.message });
    }
});

// GET TRIP BY ID (PUBLIC FOR ORGANISER TRIPS, OWNER/MEMBER ONLY FOR PRIVATE TRIPS)
router.get("/:id", async (req, res) => {
    const { id } = req.params;

    // Validate ObjectId to prevent 500 CastError
    if (!id || id.length < 24 || !/^[0-9a-fA-F]{24}$/.test(id)) {
        console.warn(`[GET_TRIP] Invalid ID format received: ${id}`);
        return res.status(400).json({ message: "Invalid trip ID format" });
    }

    try {
        const trip = await Trip.findById(id).populate('userId', 'username email avatar role');
        if (!trip) {
            console.warn(`[GET_TRIP] Trip ${id} not found`);
            return res.status(404).json({ message: "Trip not found" });
        }

        const tripCreatorRole = trip.userId?.role;
        const isPublicOrganiserTrip = trip.isPublic && tripCreatorRole === 'organiser';

        // If this is a private trip (e.g., traveler's personal trip), enforce authorization
        if (!isPublicOrganiserTrip) {
            const currentUserId = req.session?.user?.id;
            if (!currentUserId) {
                return res.status(401).json({ message: "Authentication required to view this private trip." });
            }

            const tripOwnerId = trip.userId?._id ? trip.userId._id.toString() : trip.userId.toString();
            const isOwner = tripOwnerId === currentUserId.toString();

            if (!isOwner) {
                const isApprovedMember = await Booking.findOne({
                    tripId: trip._id,
                    userId: currentUserId,
                    status: "approved"
                });

                if (!isApprovedMember) {
                    return res.status(403).json({ message: "Access denied: This trip is private." });
                }
            }
        }

        const approvedCount = await Booking.countDocuments({
            tripId: trip._id,
            status: "approved"
        });

        res.status(200).json({ ...trip.toObject(), approvedCount });
    } catch (err) {
        console.error(`[GET_TRIP] Server Error for ID ${id}:`, err.message);
        res.status(500).json({ error: "Internal server error" });
    }
});


// DELETE TRIP (ADMIN OR OWNER)
router.delete("/:id", verifyToken, async (req, res) => {
    const tripId = req.params.id;
    if (!tripId || tripId.length < 24 || !/^[0-9a-fA-F]{24}$/.test(tripId)) {
        return res.status(400).json({ message: "Invalid trip ID format" });
    }
    const userId = req.user.id;
    const userRole = req.user.role;

    console.log(`[DELETE_TRIP] Request for ID: ${tripId} by User: ${userId} (${userRole})`);

    try {
        const trip = await Trip.findById(tripId);

        if (!trip) {
            console.warn(`[DELETE_TRIP] Trip ${tripId} not found`);
            return res.status(404).json({ message: "Trip not found" });
        }

        // Check permissions: Owner only
        const isOwner = trip.userId.toString() === userId;

        if (!isOwner) {
            console.warn(`[DELETE_TRIP] Unauthorized attempt on ${tripId} by ${userId}`);
            return res.status(403).json({ message: "Unauthorized: You don't own this trip" });
        }

        // Perform deletion
        await Trip.findByIdAndDelete(tripId);
        console.log(`[DELETE_TRIP] Trip ${tripId} deleted from MongoDB`);

        // Cascade delete: Remove all bookings for this trip
        const bookingDeleteResult = await Booking.deleteMany({ tripId: new mongoose.Types.ObjectId(tripId) });
        console.log(`[DELETE_TRIP] Cascade deleted ${bookingDeleteResult.deletedCount} bookings`);

        // Cascade delete: Remove all messages for this trip
        const messageDeleteResult = await Message.deleteMany({ tripId: new mongoose.Types.ObjectId(tripId) });
        console.log(`[DELETE_TRIP] Cascade deleted ${messageDeleteResult.deletedCount} messages`);

        // Cascade delete: Remove notifications referencing this trip
        await Notification.deleteMany({ link: { $regex: tripId } });

        // Cleanup: Remove from all users' favorites
        await User.updateMany({}, { $pull: { favorites: tripId } });

        res.status(200).json({
            message: "Trip and its bookings deleted successfully",
            deletedId: tripId,
            bookingsRemoved: bookingDeleteResult.deletedCount
        });
    } catch (err) {
        console.error("[DELETE_TRIP] Server Error:", err);
        res.status(500).json({ error: "Server error during deletion", details: err.message });
    }
});

export default router;
