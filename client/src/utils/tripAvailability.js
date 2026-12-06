/**
 * Computes spot availability metrics for a trip.
 */
export const getSpotInfo = (trip, approvedCountOverride) => {
    const capacity = Math.max(1, Number(trip?.capacity) || 10);
    const taken = Math.max(
        0,
        approvedCountOverride !== undefined
            ? Number(approvedCountOverride) || 0
            : Number(trip?.approvedCount) || 0
    );
    const spotsLeft = Math.max(0, capacity - taken);
    const percentFilled = Math.min(100, Math.round((taken / capacity) * 100));

    return {
        capacity,
        taken,
        spotsLeft,
        percentFilled,
        isFull: spotsLeft === 0,
        isLow: spotsLeft > 0 && spotsLeft <= Math.max(2, Math.floor(capacity * 0.25))
    };
};

/**
 * Returns a human-readable countdown label for a trip's startDate/endDate, or null if no startDate.
 */
export const getCountdownInfo = (startDate, endDate) => {
    if (!startDate) return null;

    const start = new Date(startDate);
    if (isNaN(start.getTime())) return null;

    const now = new Date();
    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startMidnight = new Date(start.getFullYear(), start.getMonth(), start.getDate());
    const diffDays = Math.round((startMidnight - todayMidnight) / (1000 * 60 * 60 * 24));

    if (diffDays > 1) {
        return { label: `Starts in ${diffDays} days`, state: 'upcoming', days: diffDays };
    }
    if (diffDays === 1) {
        return { label: 'Starts tomorrow', state: 'soon', days: 1 };
    }
    if (diffDays === 0) {
        return { label: 'Starts today', state: 'today', days: 0 };
    }

    if (endDate) {
        const end = new Date(endDate);
        if (!isNaN(end.getTime())) {
            const endMidnight = new Date(end.getFullYear(), end.getMonth(), end.getDate());
            if (todayMidnight <= endMidnight) {
                return { label: 'Ongoing', state: 'ongoing', days: diffDays };
            }
        }
    }

    return { label: 'Completed', state: 'completed', days: diffDays };
};

