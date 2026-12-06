/**
 * Computes the traveler's payment ledger breakdown for a booking.
 */
export const getPaymentLedger = (booking, trip) => {
    const tokenPaid = Number(booking?.tokenAmount) || 0;
    const totalPackage = Number(booking?.totalAmount) || Number(trip?.price) || 0;
    const isFixedPrice = totalPackage > 0;
    const remainingBalance = isFixedPrice ? Math.max(0, totalPackage - tokenPaid) : 0;
    const isRefunded =
        booking?.paymentStatus === 'refunded' ||
        booking?.status === 'rejected' ||
        booking?.status === 'revoked';
    const isBalancePaid =
        booking?.balanceStatus === 'paid' || (isFixedPrice && remainingBalance === 0);

    return {
        tokenPaid,
        totalPackage,
        isFixedPrice,
        remainingBalance,
        isRefunded,
        isBalancePaid,
    };
};

