import express from "express";
import Message from "../models/Message.js";
import Booking from "../models/Booking.js";
import Trip from "../models/Trip.js";
import { verifyToken } from "../middleware/authMiddleware.js";

const router = express.Router();

const isValidObjectId = (id) => Boolean(id && typeof id === "string" && /^[0-9a-fA-F]{24}$/.test(id));

// Helper to inspect trip permissions (Group vs Pre-Approval Inquiry DM)
const getTripPermissions = async (tripId, userId) => {
    const trip = await Trip.findById(tripId).populate("userId", "username avatar role");
    if (!trip) return { error: { status: 404, message: "Trip not found" } };

    const ownerId = (trip.userId?._id || trip.userId).toString();
    const isCreator = ownerId === userId.toString();
    const isPublicOrganiserTrip = Boolean(trip.isPublic && trip.userId?.role === "organiser");

    const isApprovedMember = await Booking.findOne({
        tripId,
        userId,
        status: "approved"
    });

    const canGroupChat = Boolean(isApprovedMember || isCreator);
    const canInquiryDm = Boolean(canGroupChat || isPublicOrganiserTrip);

    if (!canInquiryDm) {
        return { error: { status: 403, message: "You are not an approved member of this trip." } };
    }

    return { trip, ownerId, isCreator, isPublicOrganiserTrip, canGroupChat };
};

// Get available chat channels for a trip (Group + allowed 1-on-1 DM contacts)
router.get("/:tripId/channels", verifyToken, async (req, res) => {
    try {
        const { tripId } = req.params;
        if (!isValidObjectId(tripId)) {
            return res.status(400).json({ message: "Invalid trip ID format" });
        }

        const access = await getTripPermissions(tripId, req.user.id);
        if (access.error) {
            return res.status(access.error.status).json({ message: access.error.message });
        }

        const { trip, ownerId, isCreator, canGroupChat } = access;
        const organiser = {
            _id: ownerId,
            username: trip.userId?.username || "Organiser",
            avatar: trip.userId?.avatar || ""
        };

        let travelers = [];
        if (isCreator) {
            // Include approved travelers, pending travelers, and any pre-approval inquiry DM senders
            const [bookings, dmMessages] = await Promise.all([
                Booking.find({ tripId, status: { $in: ["approved", "pending"] } })
                    .populate("userId", "username avatar"),
                Message.find({ tripId, recipientId: { $ne: null } })
                    .populate("userId", "username avatar")
                    .populate("recipientId", "username avatar")
            ]);

            const uniqueMap = new Map();
            for (const b of bookings) {
                const u = b.userId;
                const uid = (u?._id || b.userId)?.toString();
                if (uid && uid !== ownerId && !uniqueMap.has(uid)) {
                    uniqueMap.set(uid, {
                        _id: uid,
                        username: u?.username || b.userName || "Traveler",
                        avatar: u?.avatar || "",
                        relation: b.status === "approved" ? "approved" : "pending"
                    });
                }
            }

            for (const msg of dmMessages) {
                const sender = msg.userId;
                const recip = msg.recipientId;
                const senderId = (sender?._id || sender)?.toString();
                const recipId = (recip?._id || recip)?.toString();
                const other = senderId === ownerId ? recip : sender;
                const otherId = senderId === ownerId ? recipId : senderId;

                if (otherId && otherId !== ownerId && !uniqueMap.has(otherId)) {
                    uniqueMap.set(otherId, {
                        _id: otherId,
                        username: other?.username || "Traveler",
                        avatar: other?.avatar || "",
                        relation: "inquiry"
                    });
                }
            }

            travelers = Array.from(uniqueMap.values());
        }

        res.json({
            trip: {
                _id: trip._id,
                destination: trip.destination
            },
            isOrganiser: isCreator,
            canGroupChat,
            organiser,
            travelers
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get Messages for a Trip (Group Chat or Private 1-on-1 DM with ?recipientId=)
router.get("/:tripId", verifyToken, async (req, res) => {
    try {
        const { tripId } = req.params;
        const { recipientId } = req.query;

        if (!isValidObjectId(tripId)) {
            return res.status(400).json({ message: "Invalid trip ID format" });
        }

        const access = await getTripPermissions(tripId, req.user.id);
        if (access.error) {
            return res.status(access.error.status).json({ message: access.error.message });
        }

        const { ownerId, isCreator, canGroupChat } = access;

        // Private 1-on-1 DM history
        if (recipientId) {
            if (!isValidObjectId(recipientId)) {
                return res.status(400).json({ message: "Invalid recipient ID format" });
            }

            // Enforce Organiser <-> Traveler only (block Traveler <-> Traveler DMs)
            if (!isCreator && recipientId.toString() !== ownerId) {
                return res.status(403).json({
                    message: "Private DMs are only allowed between travelers and the trip organiser."
                });
            }

            const dmMessages = await Message.find({
                tripId,
                $or: [
                    { userId: req.user.id, recipientId },
                    { userId: recipientId, recipientId: req.user.id }
                ]
            }).sort({ createdAt: 1 });

            return res.json(dmMessages);
        }

        // Group Chat history strictly requires approved membership or trip ownership
        if (!canGroupChat) {
            return res.status(403).json({ message: "Crew Group Chat is restricted to approved members." });
        }

        const groupMessages = await Message.find({
            tripId,
            $or: [{ recipientId: null }, { recipientId: { $exists: false } }]
        }).sort({ createdAt: 1 });

        res.json(groupMessages);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

export default router;
