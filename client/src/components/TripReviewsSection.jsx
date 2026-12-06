import React, { useState, useEffect, useCallback } from 'react';
import { Star, Shield, Trash2, Loader2, MessageSquare } from 'lucide-react';
import api from '../service/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from './ui/toast';

export default function TripReviewsSection({ tripId, isApprovedMember, isOwner }) {
    const { user } = useAuth();
    const { toast } = useToast();
    const [reviews, setReviews] = useState([]);
    const [averageRating, setAverageRating] = useState(0);
    const [totalReviews, setTotalReviews] = useState(0);
    const [organiserRating, setOrganiserRating] = useState({ avg: 0, count: 0 });
    const [loading, setLoading] = useState(true);

    const [rating, setRating] = useState(5);
    const [hoverRating, setHoverRating] = useState(0);
    const [comment, setComment] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const fetchReviews = useCallback(async () => {
        if (!tripId) return;
        try {
            const { data } = await api.get(`/reviews/trip/${tripId}`);
            setReviews(data.reviews || []);
            setAverageRating(data.averageRating || 0);
            setTotalReviews(data.totalReviews || 0);
            setOrganiserRating(data.organiserRating || { avg: 0, count: 0 });

            if (user) {
                const myId = (user.id || user._id)?.toString();
                const mine = (data.reviews || []).find(r => (r.userId?._id || r.userId)?.toString() === myId);
                if (mine) {
                    setRating(mine.rating);
                    setComment(mine.comment);
                }
            }
        } catch (err) {
            console.error('Failed to load reviews:', err);
        } finally {
            setLoading(false);
        }
    }, [tripId, user]);

    useEffect(() => {
        fetchReviews();
    }, [fetchReviews]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!comment.trim()) {
            toast({ title: 'Missing Review', description: 'Please write a short comment about your experience.', variant: 'destructive' });
            return;
        }
        setSubmitting(true);
        try {
            await api.post(`/reviews/trip/${tripId}`, { rating, comment: comment.trim() });
            toast({ title: 'Review Saved', description: 'Thank you for rating this trip!', type: 'success' });
            await fetchReviews();
        } catch (err) {
            toast({
                title: 'Unable to Submit',
                description: err.response?.data?.message || 'Failed to submit review.',
                variant: 'destructive'
            });
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = async (reviewId) => {
        try {
            await api.delete(`/reviews/${reviewId}`);
            setComment('');
            setRating(5);
            toast({ title: 'Review Removed', description: 'Your review has been deleted.' });
            await fetchReviews();
        } catch (err) {
            toast({
                title: 'Error',
                description: err.response?.data?.message || 'Failed to delete review.',
                variant: 'destructive'
            });
        }
    };

    const myId = (user?.id || user?._id)?.toString();
    const myReview = reviews.find(r => (r.userId?._id || r.userId)?.toString() === myId);

    return (
        <div className="bg-[#0a0a0a] border border-white/10 rounded-[20px] p-6 sm:p-8 space-y-8">
            {/* Header & Aggregate Scores */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-white/10 pb-6">
                <div>
                    <div className="flex items-center gap-2 mb-2">
                        <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                        <span className="text-[10px] font-inter font-bold uppercase tracking-[0.2em] text-gray-500">
                            Verified Traveler Feedback
                        </span>
                    </div>
                    <h3 className="text-[22px] sm:text-[26px] font-urbanist font-bold text-white tracking-tight">
                        Trip Reviews & Organiser Rating
                    </h3>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                    <div className="px-4 py-3 bg-white/[0.03] border border-white/10 rounded-xl flex items-center gap-3">
                        <Star className="w-5 h-5 text-amber-400 fill-amber-400 shrink-0" />
                        <div>
                            <p className="font-urbanist font-bold text-lg text-white leading-none">
                                {totalReviews > 0 ? averageRating : 'New'}
                            </p>
                            <p className="text-[10px] font-inter text-gray-500 mt-1">
                                {totalReviews} {totalReviews === 1 ? 'Trip Review' : 'Trip Reviews'}
                            </p>
                        </div>
                    </div>

                    {organiserRating.count > 0 && (
                        <div className="px-4 py-3 bg-emerald-500/5 border border-emerald-500/20 rounded-xl flex items-center gap-3">
                            <Shield className="w-5 h-5 text-emerald-400 shrink-0" />
                            <div>
                                <p className="font-urbanist font-bold text-lg text-emerald-400 leading-none">
                                    ★ {organiserRating.avg}
                                </p>
                                <p className="text-[10px] font-inter text-gray-400 mt-1">
                                    Organiser ({organiserRating.count} {organiserRating.count === 1 ? 'rating' : 'ratings'})
                                </p>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Review Form for Approved Travelers (non-owners) */}
            {user && isApprovedMember && !isOwner && (
                <form onSubmit={handleSubmit} className="p-5 bg-white/[0.02] border border-white/10 rounded-[16px] space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <p className="font-urbanist font-bold text-white text-[16px]">
                                {myReview ? 'Update Your Review' : 'Rate This Trip & Organiser'}
                            </p>
                            <p className="text-[12px] font-inter text-gray-500">
                                Share honest feedback with future travelers.
                            </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                            {[1, 2, 3, 4, 5].map((star) => {
                                const active = (hoverRating || rating) >= star;
                                return (
                                    <button
                                        key={star}
                                        type="button"
                                        onClick={() => setRating(star)}
                                        onMouseEnter={() => setHoverRating(star)}
                                        onMouseLeave={() => setHoverRating(0)}
                                        className="p-1 transition-transform hover:scale-110 cursor-pointer"
                                        aria-label={`Rate ${star} stars`}
                                    >
                                        <Star
                                            className={`w-6 h-6 transition-colors ${
                                                active ? 'text-amber-400 fill-amber-400' : 'text-gray-700'
                                            }`}
                                        />
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <textarea
                        rows={3}
                        maxLength={600}
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="How was the itinerary, stay, and organiser coordination?"
                        className="w-full bg-[#050505] border border-white/10 focus:border-white/30 rounded-xl p-4 text-sm font-inter text-white placeholder-gray-600 outline-none resize-none"
                    />

                    <div className="flex items-center justify-end gap-3">
                        {myReview && (
                            <button
                                type="button"
                                onClick={() => handleDelete(myReview._id)}
                                className="h-10 px-4 border border-red-500/30 text-red-400 hover:bg-red-500/10 rounded-lg text-xs font-inter font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                Delete
                            </button>
                        )}
                        <button
                            type="submit"
                            disabled={submitting}
                            className="h-10 px-6 bg-white hover:bg-gray-200 text-black rounded-lg text-xs font-inter font-bold flex items-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                        >
                            {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            {myReview ? 'Update Review' : 'Submit Review'}
                        </button>
                    </div>
                </form>
            )}

            {/* Reviews List */}
            {loading ? (
                <div className="flex justify-center py-10">
                    <Loader2 className="w-6 h-6 animate-spin text-white/40" />
                </div>
            ) : reviews.length === 0 ? (
                <div className="py-12 text-center border border-dashed border-white/10 rounded-[16px]">
                    <MessageSquare className="w-8 h-8 text-white/15 mx-auto mb-3" />
                    <p className="font-urbanist font-bold text-white text-[16px] mb-1">No Reviews Yet</p>
                    <p className="text-[12px] font-inter text-gray-500">
                        Approved travelers on this trip can leave the first verified review.
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {reviews.map((rev) => (
                        <div key={rev._id} className="p-5 bg-black/40 border border-white/5 rounded-[16px] space-y-3">
                            <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center text-white font-urbanist font-bold text-sm">
                                        {(rev.userId?.username || 'T')[0].toUpperCase()}
                                    </div>
                                    <div>
                                        <p className="font-urbanist font-bold text-white text-[14px]">
                                            {rev.userId?.username || 'Traveler'}
                                        </p>
                                        <p className="text-[10px] font-inter text-gray-500">
                                            {new Date(rev.createdAt).toLocaleDateString('en-IN', {
                                                day: 'numeric',
                                                month: 'short',
                                                year: 'numeric'
                                            })}
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-0.5 bg-amber-500/10 border border-amber-500/20 px-2 py-1 rounded-md">
                                    <Star className="w-3 h-3 text-amber-400 fill-amber-400" />
                                    <span className="text-[11px] font-urbanist font-bold text-amber-300 ml-1">
                                        {rev.rating}.0
                                    </span>
                                </div>
                            </div>
                            <p className="text-[13px] font-inter text-gray-300 leading-relaxed">
                                {rev.comment}
                            </p>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

