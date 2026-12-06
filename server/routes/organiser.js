import express from "express";
import Trip from "../models/Trip.js";
import Booking from "../models/Booking.js";
import Notification from "../models/Notification.js";
import { verifyOrganiser } from "../middleware/authMiddleware.js";

const router = express.Router();

// GET ORGANISER TRIPS
router.get("/my-managed-trips", verifyOrganiser, async (req, res) => {
    try {
        const trips = await Trip.find({
            userId: req.user.id
        }).sort({ createdAt: -1 });
        res.json(trips);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET JOIN REQUESTS FOR ORGANISER
router.get("/join-requests", verifyOrganiser, async (req, res) => {
    try {
        const myTrips = await Trip.find({ userId: req.user.id }).select('_id');
        const tripIds = myTrips.map(t => t._id);

        const requests = await Booking.find({ tripId: { $in: tripIds } })
            .populate('userId', 'username email avatar')
            .populate('tripId', 'destination organiserStatus capacity price budget startDate')
            .sort({ createdAt: -1 });

        // Filter out any bookings where tripId populate failed (orphaned or deleted trips)
        const validRequests = requests.filter(req => req.tripId);

        res.json(validRequests);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// APPROVE/REJECT JOIN REQUEST (BY ORGANISER)
router.put("/requests/:id/validate", verifyOrganiser, async (req, res) => {
    try {
        const { id } = req.params;
        if (!id || id.length < 24 || !/^[0-9a-fA-F]{24}$/.test(id)) {
            return res.status(400).json({ message: "Invalid request ID format" });
        }

        const { status } = req.body; // approved, rejected, revoked
        if (!['approved', 'rejected', 'revoked'].includes(status)) {
            return res.status(400).json({ message: "Invalid status value" });
        }

        const booking = await Booking.findById(id).populate('tripId');

        if (!booking) return res.status(404).json({ message: "Request not found" });

        // Security check: Does this booking belong to a trip owned by the current user?
        if (!booking.tripId || booking.tripId.userId.toString() !== req.user.id) {
            return res.status(403).json({ message: "Unauthorized: You don't own this trip" });
        }

        // Domain Rule: Capacity constraint validation when approving a request
        if (status === 'approved') {
            const trip = booking.tripId;
            const capacity = trip.capacity || 10;
            const approvedCount = await Booking.countDocuments({
                tripId: trip._id,
                status: "approved"
            });
            if (approvedCount >= capacity) {
                return res.status(400).json({ message: `Cannot approve: Trip capacity of ${capacity} has been reached.` });
            }
        }

        booking.status = status;

        // Automated Token Refund Status on Rejection / Revocation
        if (status === 'rejected' || status === 'revoked') {
            if (booking.paymentStatus === 'paid' || booking.tokenAmount > 0) {
                booking.paymentStatus = 'refunded';
            }
        } else if (status === 'approved') {
            booking.paymentStatus = 'paid';
        }

        await booking.save();

        // Notify User
        const io = req.app.get('io');
        const formattedToken = booking.tokenAmount ? `₹${Number(booking.tokenAmount).toLocaleString('en-IN')}` : '';
        const notifMessage = (status === 'rejected' || status === 'revoked') && booking.paymentStatus === 'refunded'
            ? `Your request to join the trip to ${booking.destination} was ${status}. ${formattedToken ? `Your token deposit of ${formattedToken} has been marked as refunded.` : 'Your token deposit has been marked as refunded.'}`
            : `Your request to join the trip to ${booking.destination} has been ${status} by the organiser.`;

        const notif = new Notification({
            userId: booking.userId,
            type: "booking_status",
            message: notifMessage,
            link: `/my-trips`
        });
        await notif.save();
        if (io) io.to(`user_${booking.userId}`).emit("notification_new", notif);

        res.json(booking);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// UPDATE REMAINING BALANCE STATUS (BY ORGANISER)
router.put("/requests/:id/balance", verifyOrganiser, async (req, res) => {
    try {
        const { id } = req.params;
        if (!id || id.length < 24 || !/^[0-9a-fA-F]{24}$/.test(id)) {
            return res.status(400).json({ message: "Invalid request ID format" });
        }

        const { balanceStatus } = req.body; // 'paid' | 'unpaid'
        if (!['paid', 'unpaid'].includes(balanceStatus)) {
            return res.status(400).json({ message: "Invalid balanceStatus value" });
        }

        const booking = await Booking.findById(id).populate('tripId');
        if (!booking) return res.status(404).json({ message: "Booking not found" });

        if (!booking.tripId || booking.tripId.userId.toString() !== req.user.id) {
            return res.status(403).json({ message: "Unauthorized: You don't own this trip" });
        }

        if (booking.status !== 'approved') {
            return res.status(400).json({ message: "Only approved bookings can have their remaining balance settled." });
        }

        booking.balanceStatus = balanceStatus;
        booking.balancePaidAt = balanceStatus === 'paid' ? new Date() : null;
        await booking.save();

        if (balanceStatus === 'paid') {
            const io = req.app.get('io');
            const notif = new Notification({
                userId: booking.userId,
                type: "booking_status",
                message: `Your remaining balance for ${booking.destination} has been marked as paid by the organiser.`,
                link: `/my-trips`
            });
            await notif.save();
            if (io) io.to(`user_${booking.userId}`).emit("notification_new", notif);
        }

        res.json(booking);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

export default router;
