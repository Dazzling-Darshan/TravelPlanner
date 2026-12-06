import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, Calendar, Users, Clock, Star } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../ui/toast';
import api from '../../service/api';
import PaymentModal from '../PaymentModal';
import { calculateTokenAmount } from '../../utils/tokenCalculator';
import { getSpotInfo, getCountdownInfo } from '../../utils/tripAvailability';

const UserTripCard = ({ trip, isJoined, bookingStatus, paymentStatus }) => {
    const navigate = useNavigate();
    const { user } = useAuth();
    const toast = useToast();
    const [joining, setJoining] = React.useState(false);
    const [showPaymentModal, setShowPaymentModal] = React.useState(false);
    const [localStatus, setLocalStatus] = React.useState(null);

    const tokenInfo = React.useMemo(() => calculateTokenAmount(trip), [trip]);
    const spotInfo = React.useMemo(() => getSpotInfo(trip), [trip]);
    const countdown = React.useMemo(() => getCountdownInfo(trip.startDate, trip.endDate), [trip.startDate, trip.endDate]);
    const effectiveJoined = isJoined || localStatus !== null;
    const effectiveStatus = localStatus || bookingStatus;
    const isRejectedOrRefunded = effectiveStatus === 'rejected' || effectiveStatus === 'revoked' || paymentStatus === 'refunded';

    // Explicit Ownership Check
    const isOwner = React.useMemo(() => {
        if (!user || !trip.userId) return false;
        const tripUid = typeof trip.userId === 'object' ? trip.userId._id : trip.userId;
        return tripUid?.toString() === user.id?.toString();
    }, [user, trip.userId]);

    const [imgSrc, setImgSrc] = React.useState(
        trip.tripData?.locationInfo?.photoUrl ||
        trip.tripData?.hotels?.[0]?.imageUrl ||
        'https://images.unsplash.com/photo-1469474968028-56623f02e42e?w=800'
    );

    const handleImageError = () => {
        setImgSrc('https://images.unsplash.com/photo-1469474968028-56623f02e42e?w=800');
    };

    const handleJoinClick = (e) => {
        e.preventDefault();
        e.stopPropagation();

        if (!user) {
            toast.error("Please login to join trips");
            navigate('/login');
            return;
        }

        setShowPaymentModal(true);
    };

    const processJoinPayment = async () => {
        setJoining(true);
        try {
            await api.post('/bookings/join', {
                destination: trip.destination,
                tripId: trip._id,
                hotelName: trip.tripData?.hotels?.[0]?.hotelName || "Main Accommodation",
                hotelImage: imgSrc,
                tokenAmount: tokenInfo.amount,
                price: tokenInfo.isOrganiserFixed
                    ? `₹${tokenInfo.fullPrice} (Token: ₹${tokenInfo.formattedAmount})`
                    : `₹${tokenInfo.formattedAmount} (Token)`
            });
            setShowPaymentModal(false);
            setLocalStatus('pending');
            toast.success(`₹${tokenInfo.formattedAmount} token deposit authorized! Join request sent.`);
        } catch (err) {
            toast.error(err.response?.data?.message || "Failed to join trip");
        } finally {
            setJoining(false);
        }
    };

    return (
        <div
            onClick={() => navigate(`/view-trip/${trip._id}`)}
            className='border border-white/10 rounded-[20px] p-4 sm:p-5 hover:bg-white/[0.03] transition-colors cursor-pointer h-full flex flex-col bg-[#0a0a0a] group relative overflow-hidden'
        >
            <div className="relative h-[180px] sm:h-[220px] w-full mb-4 sm:mb-6 overflow-hidden rounded-[14px]">
                <div className="absolute inset-0 bg-black/20 z-10 group-hover:bg-transparent transition-colors duration-500 pointer-events-none"></div>
                <img
                    src={imgSrc}
                    alt={trip.destination}
                    className='h-full w-full object-cover transition-transform duration-1000 group-hover:scale-105'
                    onError={handleImageError}
                />

                {/* Countdown Badge */}
                {countdown && (
                    <div className={`absolute top-3 left-3 px-2.5 py-1 backdrop-blur-md rounded-full text-[9px] sm:text-[10px] font-urbanist font-bold tracking-wide z-20 flex items-center gap-1 border ${
                        countdown.state === 'today' || countdown.state === 'soon'
                            ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                            : countdown.state === 'ongoing'
                                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                                : countdown.state === 'completed'
                                    ? 'bg-white/10 border-white/20 text-gray-300'
                                    : 'bg-black/60 border-white/15 text-white'
                    }`}>
                        <Clock className="w-2.5 h-2.5 shrink-0" />
                        {countdown.label}
                    </div>
                )}

                {/* Duration Badge */}
                <div className="absolute top-3 right-3 px-3 py-1.5 bg-black/50 backdrop-blur-md rounded-full text-[10px] sm:text-[11px] font-urbanist font-bold shadow-sm tracking-wide text-white z-20">
                    {trip.duration || trip.tripData?.duration || 3} Days
                </div>

                {/* Status Badge */}
                {trip.status === 'approved' && (
                    <div className="absolute bottom-3 left-3 px-3 py-1 bg-white/10 backdrop-blur-md border border-white/20 rounded-md text-[9px] sm:text-[10px] font-urbanist font-bold text-white uppercase tracking-widest z-20">
                        Verified
                    </div>
                )}

                {/* Organiser Rating Badge */}
                {trip.organiserRating?.count > 0 && (
                    <div className="absolute bottom-3 right-3 px-2.5 py-1 bg-black/70 backdrop-blur-md border border-amber-500/30 rounded-md text-[10px] font-urbanist font-bold text-amber-300 z-20 flex items-center gap-1">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                        <span>{trip.organiserRating.avg}</span>
                        <span className="text-gray-400 font-inter font-normal">({trip.organiserRating.count})</span>
                    </div>
                )}
            </div>

            <div className='flex justify-between items-start mb-2'>
                <h2 className='font-urbanist font-bold text-[18px] sm:text-[22px] tracking-tight leading-tight truncate flex-1 text-white pr-2'>
                    {trip.destination || 'Unnamed Adventure'}
                </h2>
            </div>

            <div className='flex flex-col gap-1.5 sm:gap-2 mb-4 sm:mb-6'>
                <p className='text-[12px] sm:text-[13px] text-gray-400 font-inter flex items-center gap-1.5'>
                    <Calendar className='w-3.5 h-3.5 sm:w-4 sm:h-4 opacity-70' />
                    {trip.startDate ? new Date(trip.startDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'Flexible'}
                    {trip.endDate ? ` - ${new Date(trip.endDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}
                </p>
                <p className='text-[13px] sm:text-[14px] text-gray-400 font-inter leading-relaxed line-clamp-2'>
                    {trip.tripData?.itinerary?.[0]?.theme || `Exploring the wonders of ${trip.destination}`}
                </p>
            </div>

            {/* Spot Availability Bar */}
            <div className="mb-4">
                <div className="flex items-center justify-between text-[10px] font-inter font-bold mb-1.5">
                    <span className="text-gray-400 flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        Availability
                    </span>
                    <span className={
                        spotInfo.isFull
                            ? 'text-red-400'
                            : spotInfo.isLow
                                ? 'text-amber-400'
                                : 'text-emerald-400'
                    }>
                        {spotInfo.isFull ? 'Trip Full' : `${spotInfo.spotsLeft} of ${spotInfo.capacity} spots left`}
                    </span>
                </div>
                <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden">
                    <div
                        className={`h-full rounded-full transition-all duration-500 ${
                            spotInfo.isFull
                                ? 'bg-red-500'
                                : spotInfo.isLow
                                    ? 'bg-amber-400'
                                    : 'bg-emerald-500'
                        }`}
                        style={{ width: `${Math.max(spotInfo.percentFilled, spotInfo.taken > 0 ? 8 : 0)}%` }}
                    />
                </div>
            </div>

            {/* Bottom Section */}
            <div className="flex items-end justify-between mt-auto pt-4 sm:pt-6 border-t border-white/10 gap-2">

                {/* Budget & Token Info */}
                <div className='flex flex-col'>
                    <span className='text-[10px] sm:text-[11px] font-inter text-gray-500 font-medium tracking-wider mb-0.5'>
                        {trip.price > 0 ? 'Package' : 'Est. Budget'}
                    </span>
                    <span className='font-urbanist font-bold text-[16px] sm:text-[18px] text-white'>
                        {trip.price > 0 ? `₹${Number(trip.price).toLocaleString('en-IN')}` : `₹${trip.budget === 'Luxury' ? '50,000+' : trip.budget === 'Standard' ? '20,000+' : '10,000+'}`}
                    </span>
                    <span className='text-[10px] text-emerald-400 font-inter font-bold mt-0.5'>
                        Token: ₹{tokenInfo.formattedAmount}
                    </span>
                </div>

                {/* Actions */}
                <div className="flex gap-2">
                    {isOwner ? (
                        <button
                            onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                navigate('/organiser');
                            }}
                            className="px-4 sm:px-6 h-9 sm:h-10 bg-white text-black hover:bg-gray-200 rounded-lg text-[12px] sm:text-[13px] font-inter font-bold transition-all shadow-lg active:scale-95"
                        >
                            Manage
                        </button>
                    ) : (
                        <>
                            {!effectiveJoined && (
                                <button
                                    onClick={(e) => {
                                        e.preventDefault();
                                        e.stopPropagation();
                                        navigate(`/view-trip/${trip._id}`);
                                    }}
                                    className="w-9 sm:w-10 h-9 sm:h-10 flex items-center justify-center bg-white/5 hover:bg-white/10 text-white rounded-lg transition-colors border border-white/10"
                                    title="View Details"
                                >
                                    <Eye className="w-4 h-4" />
                                </button>
                            )}

                            <button
                                onClick={!effectiveJoined && !spotInfo.isFull ? handleJoinClick : undefined}
                                disabled={joining || (!effectiveJoined && spotInfo.isFull)}
                                className={`px-4 sm:px-5 h-9 sm:h-10 rounded-lg text-[12px] sm:text-[13px] font-inter font-bold transition-all flex items-center justify-center gap-1.5 min-w-[80px] sm:min-w-[100px]
                                        ${isRejectedOrRefunded
                                        ? 'bg-sky-500/10 border border-sky-500/30 text-sky-400 cursor-default'
                                        : effectiveJoined
                                            ? 'bg-transparent border border-white/20 text-white cursor-default'
                                            : spotInfo.isFull
                                                ? 'bg-white/5 border border-white/10 text-gray-500 cursor-not-allowed'
                                                : 'bg-white text-black hover:bg-gray-200 shadow-lg active:scale-95'}`}
                            >
                                {joining ? (
                                    <div className="w-3.5 h-3.5 border-2 border-black border-t-transparent rounded-full animate-spin"></div>
                                ) : effectiveJoined ? (
                                    <div className='flex items-center gap-1.5'>
                                        <div className={`w-1.5 h-1.5 rounded-full ${
                                            effectiveStatus === 'approved'
                                                ? 'bg-emerald-500 animate-pulse'
                                                : isRejectedOrRefunded
                                                    ? 'bg-sky-400'
                                                    : 'bg-amber-400 animate-pulse'
                                        }`}></div>
                                        {effectiveStatus === 'approved'
                                            ? 'Joined'
                                            : isRejectedOrRefunded
                                                ? 'Rejected • Refunded'
                                                : 'Requested'}
                                    </div>
                                ) : spotInfo.isFull ? (
                                    'Trip Full'
                                ) : (
                                    `Join • ₹${tokenInfo.formattedAmount}`
                                )}
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* Token Deposit Payment Modal */}
            <PaymentModal
                isOpen={showPaymentModal}
                onClose={() => setShowPaymentModal(false)}
                onSuccess={processJoinPayment}
                amount={tokenInfo.amount}
                itemName={trip.destination}
                tokenDetails={tokenInfo}
                fullPrice={tokenInfo.isOrganiserFixed ? tokenInfo.fullPrice : null}
            />
        </div>
    );
};

export default UserTripCard;
