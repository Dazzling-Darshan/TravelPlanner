import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    LayoutDashboard, Users, Map, Receipt, Star, Shield, Search,
    Trash2, CheckCircle, XCircle, Globe, Lock, ArrowUpRight,
    Activity, RefreshCw, BadgeCheck
} from 'lucide-react';
import api from '../service/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/ui/toast';
import { Button } from '../components/ui/button';
import { getTripThumbnail, handleThumbnailError } from '../utils/tripImage';
import { getPaymentLedger } from '../utils/paymentLedger';

const AdminStatCard = ({ label, value, subtext, icon: Icon, accent = 'text-white' }) => (
    <div className="bg-white/[0.02] border border-white/10 p-6 rounded-sm hover:border-white/25 transition-all">
        <div className="flex items-center justify-between mb-4">
            <span className="text-[9px] font-black uppercase tracking-[0.25em] text-gray-500">{label}</span>
            <Icon className={`w-4 h-4 ${accent}`} />
        </div>
        <div className={`text-3xl font-urbanist font-bold tracking-tight ${accent}`}>{value}</div>
        {subtext && <p className="text-[10px] font-inter text-gray-500 mt-1.5">{subtext}</p>}
    </div>
);

export default function AdminDashboard() {
    const { user, loading: authLoading } = useAuth();
    const navigate = useNavigate();
    const { toast } = useToast();

    const [activeTab, setActiveTab] = useState('overview');
    const [loading, setLoading] = useState(true);
    const [overview, setOverview] = useState({ stats: {}, recentUsers: [], recentBookings: [] });
    const [users, setUsers] = useState([]);
    const [trips, setTrips] = useState([]);
    const [bookings, setBookings] = useState([]);
    const [reviews, setReviews] = useState([]);

    const [searchQuery, setSearchQuery] = useState('');
    const [roleFilter, setRoleFilter] = useState('all');
    const [bookingFilter, setBookingFilter] = useState('all');

    const fetchAdminData = useCallback(async () => {
        setLoading(true);
        try {
            const [ovRes, usersRes, tripsRes, bookingsRes, reviewsRes] = await Promise.all([
                api.get('/admin/overview'),
                api.get('/admin/users'),
                api.get('/admin/trips'),
                api.get('/admin/bookings'),
                api.get('/admin/reviews'),
            ]);
            setOverview(ovRes.data);
            setUsers(usersRes.data);
            setTrips(tripsRes.data);
            setBookings(bookingsRes.data);
            setReviews(reviewsRes.data);
        } catch (err) {
            toast({
                title: 'Load Failed',
                description: err.response?.data?.message || 'Unable to load admin console data.',
                variant: 'destructive',
            });
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        if (authLoading) return;
        if (!user) {
            navigate('/login');
            return;
        }
        if (user.role !== 'admin') {
            toast({
                title: 'Access Denied',
                description: 'Administrator privileges required.',
                variant: 'destructive',
            });
            navigate('/');
            return;
        }
        fetchAdminData();
    }, [user, authLoading, navigate, fetchAdminData, toast]);

    const handleUserUpdate = async (userId, updates) => {
        try {
            const { data } = await api.put(`/admin/users/${userId}`, updates);
            setUsers((prev) => prev.map((u) => (u._id === userId ? data : u)));
            toast({ title: 'User Updated', description: `${data.username} synchronized.`, type: 'success' });
        } catch (err) {
            toast({ title: 'Error', description: err.response?.data?.message || 'Failed to update user.', variant: 'destructive' });
        }
    };

    const handleDeleteUser = async (targetUser) => {
        if (!window.confirm(`Delete user "${targetUser.username}" and all their trips/bookings?`)) return;
        try {
            await api.delete(`/admin/users/${targetUser._id}`);
            setUsers((prev) => prev.filter((u) => u._id !== targetUser._id));
            toast({ title: 'User Removed', description: `${targetUser.username} deleted.`, type: 'success' });
            fetchAdminData();
        } catch (err) {
            toast({ title: 'Error', description: err.response?.data?.message || 'Failed to delete user.', variant: 'destructive' });
        }
    };

    const handleTripToggle = async (tripId, updates) => {
        try {
            const { data } = await api.put(`/admin/trips/${tripId}`, updates);
            setTrips((prev) => prev.map((t) => (t._id === tripId ? { ...t, ...data } : t)));
            toast({ title: 'Trip Updated', description: 'Trip visibility/status updated.', type: 'success' });
        } catch (err) {
            toast({ title: 'Error', description: err.response?.data?.message || 'Failed to update trip.', variant: 'destructive' });
        }
    };

    const handleDeleteTrip = async (trip) => {
        if (!window.confirm(`Delete trip to "${trip.destination}" permanently?`)) return;
        try {
            await api.delete(`/admin/trips/${trip._id}`);
            setTrips((prev) => prev.filter((t) => t._id !== trip._id));
            toast({ title: 'Trip Purged', description: 'Trip and related records deleted.', type: 'success' });
            fetchAdminData();
        } catch (err) {
            toast({ title: 'Error', description: err.response?.data?.message || 'Failed to delete trip.', variant: 'destructive' });
        }
    };

    const handleBookingStatus = async (bookingId, status) => {
        try {
            const { data } = await api.put(`/admin/bookings/${bookingId}`, { status });
            setBookings((prev) => prev.map((b) => (b._id === bookingId ? { ...b, ...data } : b)));
            toast({ title: 'Booking Updated', description: `Booking marked as ${status}.`, type: 'success' });
            fetchAdminData();
        } catch (err) {
            toast({ title: 'Error', description: err.response?.data?.message || 'Failed to update booking.', variant: 'destructive' });
        }
    };

    const handleDeleteReview = async (reviewId) => {
        if (!window.confirm('Remove this review from the platform?')) return;
        try {
            await api.delete(`/admin/reviews/${reviewId}`);
            setReviews((prev) => prev.filter((r) => r._id !== reviewId));
            toast({ title: 'Review Removed', description: 'Review deleted.', type: 'success' });
        } catch (err) {
            toast({ title: 'Error', description: err.response?.data?.message || 'Failed to delete review.', variant: 'destructive' });
        }
    };

    const q = searchQuery.trim().toLowerCase();

    const filteredUsers = useMemo(() => {
        return users.filter((u) => {
            const matchesRole = roleFilter === 'all' || u.role === roleFilter;
            const matchesQuery =
                !q ||
                u.username?.toLowerCase().includes(q) ||
                u.email?.toLowerCase().includes(q);
            return matchesRole && matchesQuery;
        });
    }, [users, roleFilter, q]);

    const filteredTrips = useMemo(() => {
        return trips.filter((t) => {
            if (!q) return true;
            return (
                t.destination?.toLowerCase().includes(q) ||
                t.userId?.username?.toLowerCase().includes(q) ||
                t.budget?.toLowerCase().includes(q)
            );
        });
    }, [trips, q]);

    const filteredBookings = useMemo(() => {
        return bookings.filter((b) => {
            const matchesStatus = bookingFilter === 'all' || b.status === bookingFilter;
            const matchesQuery =
                !q ||
                b.userId?.username?.toLowerCase().includes(q) ||
                b.destination?.toLowerCase().includes(q) ||
                b.tripId?.destination?.toLowerCase().includes(q);
            return matchesStatus && matchesQuery;
        });
    }, [bookings, bookingFilter, q]);

    const filteredReviews = useMemo(() => {
        return reviews.filter((r) => {
            if (!q) return true;
            return (
                r.userId?.username?.toLowerCase().includes(q) ||
                r.organiserId?.username?.toLowerCase().includes(q) ||
                r.tripId?.destination?.toLowerCase().includes(q) ||
                r.comment?.toLowerCase().includes(q)
            );
        });
    }, [reviews, q]);

    if (authLoading || loading) {
        return (
            <div className="h-[calc(100vh-64px)] flex items-center justify-center bg-[#050505]">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-10 h-10 border-t-2 border-white rounded-full animate-spin" />
                    <span className="font-urbanist font-bold text-[10px] uppercase tracking-[0.4em] text-gray-500">
                        Initializing Admin Console
                    </span>
                </div>
            </div>
        );
    }

    const navItems = [
        { id: 'overview', label: 'Overview', icon: LayoutDashboard },
        { id: 'users', label: 'Users', icon: Users, count: users.length },
        { id: 'trips', label: 'Trips', icon: Map, count: trips.length },
        { id: 'bookings', label: 'Bookings', icon: Receipt, count: overview.stats?.pendingBookings },
        { id: 'reviews', label: 'Reviews', icon: Star, count: reviews.length },
    ];

    const s = overview.stats || {};

    return (
        <div className="min-h-[calc(100vh-64px)] bg-[#050505] text-white selection:bg-white/20 font-inter flex flex-col lg:flex-row overflow-x-hidden">
            {/* Sidebar (Desktop) / Bottom Bar (Mobile) */}
            <aside className="fixed bottom-0 left-0 right-0 z-30 lg:sticky lg:top-16 lg:w-64 bg-[#0a0a0a] border-t lg:border-t-0 lg:border-r border-white/5 flex lg:flex-col h-16 lg:h-[calc(100vh-64px)] shrink-0 backdrop-blur-xl lg:backdrop-blur-none">
                <div className="flex-1 lg:p-8 flex lg:flex-col items-center lg:items-stretch">
                    <div className="hidden lg:flex lg:items-center gap-3 mb-10">
                        <div className="w-10 h-10 bg-white flex items-center justify-center text-black shrink-0 rounded-sm">
                            <Shield className="w-5 h-5" />
                        </div>
                        <div className="overflow-hidden">
                            <h2 className="font-urbanist font-black text-white text-[10px] uppercase tracking-[0.3em] truncate">
                                Admin Console
                            </h2>
                            <p className="text-[9px] text-emerald-400 font-bold uppercase tracking-[0.2em] truncate">
                                {user?.username}
                            </p>
                        </div>
                    </div>

                    <nav className="flex lg:flex-col flex-1 justify-around lg:justify-start lg:space-y-2">
                        {navItems.map((item) => (
                            <button
                                key={item.id}
                                onClick={() => {
                                    setActiveTab(item.id);
                                    setSearchQuery('');
                                }}
                                className={`flex flex-col lg:flex-row items-center justify-between gap-1 lg:gap-3 p-2 lg:px-4 lg:py-3 transition-all relative cursor-pointer ${
                                    activeTab === item.id ? 'text-white bg-white/[0.04]' : 'text-gray-500 hover:text-gray-300'
                                }`}
                            >
                                {activeTab === item.id && (
                                    <div className="absolute top-0 lg:left-0 lg:top-0 lg:bottom-0 h-0.5 lg:h-auto lg:w-1 bg-white left-2 right-2 lg:right-auto" />
                                )}
                                <div className="flex flex-col lg:flex-row items-center gap-1 lg:gap-3">
                                    <item.icon className="w-4 h-4 lg:w-4 lg:h-4" />
                                    <span className="text-[8px] lg:text-[11px] font-black uppercase tracking-[0.15em] lg:tracking-[0.25em]">
                                        {item.label}
                                    </span>
                                </div>
                                {item.count > 0 && (
                                    <span className="hidden lg:inline-flex px-2 py-0.5 text-[9px] font-black bg-white/10 text-gray-300 rounded-sm">
                                        {item.count}
                                    </span>
                                )}
                            </button>
                        ))}
                    </nav>

                    <div className="hidden lg:block mt-auto pt-6 border-t border-white/5">
                        <Button
                            variant="outline"
                            onClick={fetchAdminData}
                            className="w-full h-10 border-white/15 bg-transparent text-white hover:bg-white hover:text-black text-[10px] font-black uppercase tracking-widest rounded-sm gap-2"
                        >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Refresh Data
                        </Button>
                    </div>
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 p-6 md:p-10 lg:p-12 pb-24 lg:pb-12 overflow-y-auto">
                <div className="max-w-7xl mx-auto space-y-8">
                    {/* Header */}
                    <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-white/10">
                        <div>
                            <p className="text-[10px] font-black uppercase tracking-[0.35em] text-emerald-400 mb-2">
                                Platform Governance
                            </p>
                            <h1 className="text-3xl sm:text-4xl font-urbanist font-bold tracking-tight text-white capitalize">
                                {activeTab} Management
                            </h1>
                        </div>

                        {activeTab !== 'overview' && (
                            <div className="relative w-full sm:w-72">
                                <Search className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder={`Search ${activeTab}...`}
                                    className="w-full h-10 bg-[#0a0a0a] border border-white/10 rounded-sm pl-10 pr-4 text-xs text-white placeholder-gray-600 outline-none focus:border-white/30"
                                />
                            </div>
                        )}
                    </header>

                    {/* OVERVIEW TAB */}
                    {activeTab === 'overview' && (
                        <div className="space-y-8">
                            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
                                <AdminStatCard
                                    label="Travelers & Organisers"
                                    value={(s.totalUsers || 0) + (s.totalOrganisers || 0)}
                                    subtext={`${s.totalUsers || 0} Travelers • ${s.totalOrganisers || 0} Organisers`}
                                    icon={Users}
                                />
                                <AdminStatCard
                                    label="Platform Trips"
                                    value={s.totalTrips || 0}
                                    subtext={`${s.publicTrips || 0} Public Organiser Trips`}
                                    icon={Map}
                                />
                                <AdminStatCard
                                    label="Bookings & Requests"
                                    value={s.totalBookings || 0}
                                    subtext={`${s.approvedBookings || 0} Approved • ${s.pendingBookings || 0} Pending`}
                                    icon={Activity}
                                    accent="text-amber-400"
                                />
                                <AdminStatCard
                                    label="Active Token Volume"
                                    value={`₹${Number(s.totalTokenVolume || 0).toLocaleString('en-IN')}`}
                                    subtext={`${s.totalReviews || 0} Verified Reviews`}
                                    icon={Receipt}
                                    accent="text-emerald-400"
                                />
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                {/* Recent Users */}
                                <div className="bg-white/[0.02] border border-white/10 rounded-sm overflow-hidden">
                                    <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
                                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-white">Recent Accounts</h3>
                                        <button onClick={() => setActiveTab('users')} className="text-[10px] font-bold text-gray-400 hover:text-white cursor-pointer">
                                            View All →
                                        </button>
                                    </div>
                                    <div className="divide-y divide-white/5">
                                        {(overview.recentUsers || []).map((u) => (
                                            <div key={u._id} className="px-6 py-4 flex items-center justify-between">
                                                <div>
                                                    <p className="text-sm font-bold text-white">{u.username}</p>
                                                    <p className="text-xs text-gray-500">{u.email}</p>
                                                </div>
                                                <span className={`px-2.5 py-1 text-[9px] font-black uppercase tracking-widest rounded-sm border ${
                                                    u.role === 'admin'
                                                        ? 'border-purple-500/30 bg-purple-500/10 text-purple-300'
                                                        : u.role === 'organiser'
                                                            ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                                                            : 'border-white/10 bg-white/5 text-gray-300'
                                                }`}>
                                                    {u.role}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Recent Bookings */}
                                <div className="bg-white/[0.02] border border-white/10 rounded-sm overflow-hidden">
                                    <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
                                        <h3 className="text-[10px] font-black uppercase tracking-[0.3em] text-white">Recent Bookings</h3>
                                        <button onClick={() => setActiveTab('bookings')} className="text-[10px] font-bold text-gray-400 hover:text-white cursor-pointer">
                                            View All →
                                        </button>
                                    </div>
                                    <div className="divide-y divide-white/5">
                                        {(overview.recentBookings || []).map((b) => (
                                            <div key={b._id} className="px-6 py-4 flex items-center justify-between gap-4">
                                                <div className="min-w-0">
                                                    <p className="text-sm font-bold text-white truncate">{b.userId?.username || b.userName}</p>
                                                    <p className="text-xs text-gray-500 truncate">{b.tripId?.destination || b.destination}</p>
                                                </div>
                                                <span className={`text-[10px] font-black uppercase tracking-widest shrink-0 ${
                                                    b.status === 'approved' ? 'text-emerald-400' :
                                                    b.status === 'pending' ? 'text-amber-400' : 'text-sky-400'
                                                }`}>
                                                    {b.status}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* USERS TAB */}
                    {activeTab === 'users' && (
                        <div className="space-y-4">
                            <div className="flex flex-wrap gap-2">
                                {['all', 'user', 'organiser', 'admin'].map((r) => (
                                    <button
                                        key={r}
                                        onClick={() => setRoleFilter(r)}
                                        className={`px-4 h-9 text-[10px] font-black uppercase tracking-widest rounded-sm border transition-all cursor-pointer ${
                                            roleFilter === r
                                                ? 'bg-white text-black border-white'
                                                : 'bg-white/[0.02] text-gray-400 border-white/10 hover:text-white'
                                        }`}
                                    >
                                        {r === 'all' ? 'All Roles' : r}
                                    </button>
                                ))}
                            </div>

                            <div className="bg-white/[0.02] border border-white/10 rounded-sm overflow-x-auto">
                                <table className="w-full text-left">
                                    <thead className="bg-white/[0.03] border-b border-white/10">
                                        <tr>
                                            <th className="px-6 py-4 text-[9px] font-black text-gray-500 uppercase tracking-[0.2em]">User</th>
                                            <th className="px-6 py-4 text-[9px] font-black text-gray-500 uppercase tracking-[0.2em]">Provider</th>
                                            <th className="px-6 py-4 text-[9px] font-black text-gray-500 uppercase tracking-[0.2em]">Role</th>
                                            <th className="px-6 py-4 text-[9px] font-black text-gray-500 uppercase tracking-[0.2em]">Verified</th>
                                            <th className="px-6 py-4 text-[9px] font-black text-gray-500 uppercase tracking-[0.2em] text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-white/5">
                                        {filteredUsers.map((u) => {
                                            const isSelf = u._id === (user?.id || user?._id);
                                            return (
                                                <tr key={u._id} className="hover:bg-white/[0.02]">
                                                    <td className="px-6 py-4">
                                                        <div className="flex items-center gap-3">
                                                            <div className="w-9 h-9 rounded-sm bg-white/10 border border-white/10 flex items-center justify-center text-xs font-black shrink-0 overflow-hidden">
                                                                {u.avatar ? (
                                                                    <img src={u.avatar} alt={u.username} className="w-full h-full object-cover" />
                                                                ) : (
                                                                    u.username?.[0]?.toUpperCase()
                                                                )}
                                                            </div>
                                                            <div>
                                                                <p className="text-sm font-bold text-white">
                                                                    {u.username} {isSelf && <span className="text-[10px] text-emerald-400">(You)</span>}
                                                                </p>
                                                                <p className="text-xs text-gray-500">{u.email}</p>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-4 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                                                        {u.authProvider || 'local'}
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <select
                                                            value={u.role}
                                                            disabled={isSelf}
                                                            onChange={(e) => handleUserUpdate(u._id, { role: e.target.value })}
                                                            className="h-8 bg-[#111] border border-white/15 rounded-sm px-2.5 text-xs font-bold text-white outline-none disabled:opacity-50"
                                                        >
                                                            <option value="user">user</option>
                                                            <option value="organiser">organiser</option>
                                                            <option value="admin">admin</option>
                                                        </select>
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <button
                                                            disabled={isSelf}
                                                            onClick={() => handleUserUpdate(u._id, { isVerified: !u.isVerified })}
                                                            className={`px-3 py-1 rounded-sm text-[9px] font-black uppercase tracking-widest border flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                                                                u.isVerified
                                                                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                                                                    : 'border-amber-500/30 bg-amber-500/10 text-amber-400'
                                                            }`}
                                                        >
                                                            <BadgeCheck className="w-3 h-3" />
                                                            {u.isVerified ? 'Verified' : 'Unverified'}
                                                        </button>
                                                    </td>
                                                    <td className="px-6 py-4 text-right">
                                                        {!isSelf && (
                                                            <button
                                                                onClick={() => handleDeleteUser(u)}
                                                                className="p-2 text-gray-500 hover:text-red-400 hover:bg-red-500/10 rounded-sm transition-colors cursor-pointer"
                                                                title="Delete User"
                                                            >
                                                                <Trash2 className="w-4 h-4" />
                                                            </button>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* TRIPS TAB */}
                    {activeTab === 'trips' && (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {filteredTrips.map((trip) => (
                                <div key={trip._id} className="bg-white/[0.02] border border-white/10 rounded-sm overflow-hidden flex flex-col">
                                    <div className="h-40 relative bg-black/50 overflow-hidden">
                                        <img
                                            src={getTripThumbnail(trip)}
                                            alt={trip.destination}
                                            className="w-full h-full object-cover opacity-85"
                                            onError={(e) => handleThumbnailError(e, trip)}
                                        />
                                        <div className="absolute top-3 left-3 px-2.5 py-1 bg-black/70 border border-white/15 text-[9px] font-black uppercase tracking-widest rounded-sm flex items-center gap-1">
                                            {trip.isPublic ? <Globe className="w-3 h-3 text-emerald-400" /> : <Lock className="w-3 h-3 text-gray-400" />}
                                            {trip.isPublic ? 'Public' : 'Private'}
                                        </div>
                                        <div className="absolute top-3 right-3 px-2.5 py-1 bg-black/70 border border-white/15 text-[9px] font-black uppercase tracking-widest rounded-sm">
                                            {trip.approvedCount || 0}/{trip.capacity || 10} Joined
                                        </div>
                                    </div>
                                    <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                                        <div>
                                            <h3 className="font-urbanist font-bold text-lg text-white truncate">{trip.destination}</h3>
                                            <p className="text-xs text-gray-400 mt-1">
                                                Host: <span className="text-white font-semibold">{trip.userId?.username || 'Unknown'}</span> ({trip.userId?.role || 'user'})
                                            </p>
                                            <p className="text-[11px] text-gray-500 mt-1">
                                                {trip.duration || 3} Days • {trip.budget || 'Standard'} {trip.price > 0 ? `• ₹${Number(trip.price).toLocaleString('en-IN')}` : ''}
                                            </p>
                                        </div>

                                        <div className="flex items-center justify-between gap-2 pt-4 border-t border-white/10">
                                            <button
                                                onClick={() => handleTripToggle(trip._id, { isPublic: !trip.isPublic })}
                                                className="px-3 h-8 bg-white/5 hover:bg-white hover:text-black border border-white/10 text-[9px] font-black uppercase tracking-widest rounded-sm transition-all cursor-pointer"
                                            >
                                                {trip.isPublic ? 'Make Private' : 'Make Public'}
                                            </button>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={() => navigate(`/view-trip/${trip._id}`)}
                                                    className="p-2 bg-white/5 hover:bg-white text-gray-400 hover:text-black rounded-sm transition-all cursor-pointer"
                                                    title="View Trip"
                                                >
                                                    <ArrowUpRight className="w-4 h-4" />
                                                </button>
                                                <button
                                                    onClick={() => handleDeleteTrip(trip)}
                                                    className="p-2 bg-white/5 hover:bg-red-500 text-gray-400 hover:text-white rounded-sm transition-all cursor-pointer"
                                                    title="Delete Trip"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* BOOKINGS TAB */}
                    {activeTab === 'bookings' && (
                        <div className="space-y-4">
                            <div className="flex flex-wrap gap-2">
                                {['all', 'pending', 'approved', 'rejected', 'revoked'].map((st) => (
                                    <button
                                        key={st}
                                        onClick={() => setBookingFilter(st)}
                                        className={`px-4 h-9 text-[10px] font-black uppercase tracking-widest rounded-sm border transition-all cursor-pointer ${
                                            bookingFilter === st
                                                ? 'bg-white text-black border-white'
                                                : 'bg-white/[0.02] text-gray-400 border-white/10 hover:text-white'
                                        }`}
                                    >
                                        {st}
                                    </button>
                                ))}
                            </div>

                            <div className="bg-white/[0.02] border border-white/10 rounded-sm overflow-x-auto">
                                <table className="w-full text-left">
                                    <thead className="bg-white/[0.03] border-b border-white/10">
                                        <tr>
                                            <th className="px-6 py-4 text-[9px] font-black text-gray-500 uppercase tracking-[0.2em]">Traveler</th>
                                            <th className="px-6 py-4 text-[9px] font-black text-gray-500 uppercase tracking-[0.2em]">Trip & Ledger</th>
                                            <th className="px-6 py-4 text-[9px] font-black text-gray-500 uppercase tracking-[0.2em]">Status</th>
                                            <th className="px-6 py-4 text-[9px] font-black text-gray-500 uppercase tracking-[0.2em] text-right">Moderation</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-white/5">
                                        {filteredBookings.map((b) => {
                                            const ledger = getPaymentLedger(b, b.tripId);
                                            return (
                                                <tr key={b._id} className="hover:bg-white/[0.02]">
                                                    <td className="px-6 py-4">
                                                        <p className="text-sm font-bold text-white">{b.userId?.username || b.userName}</p>
                                                        <p className="text-xs text-gray-500">{b.userId?.email || b.userEmail}</p>
                                                    </td>
                                                    <td className="px-6 py-4">
                                                        <p className="text-xs font-bold text-white">{b.tripId?.destination || b.destination}</p>
                                                        <p className={`text-[10px] font-bold mt-0.5 ${ledger.isRefunded ? 'text-sky-400' : 'text-emerald-400'}`}>
                                                            Token: ₹{ledger.tokenPaid.toLocaleString('en-IN')} ({ledger.isRefunded ? 'Refunded' : 'Paid'})
                                                            {!ledger.isRefunded && ledger.isFixedPrice && ` • Bal: ₹${ledger.remainingBalance.toLocaleString('en-IN')} (${ledger.isBalancePaid ? 'Settled' : 'Due'})`}
                                                        </p>
                                                    </td>
                                                    <td className="px-6 py-4 text-[10px] font-black uppercase tracking-widest">
                                                        <span className={
                                                            b.status === 'approved' ? 'text-emerald-400' :
                                                            b.status === 'pending' ? 'text-amber-400' : 'text-sky-400'
                                                        }>
                                                            {b.status}
                                                        </span>
                                                    </td>
                                                    <td className="px-6 py-4 text-right">
                                                        <div className="flex items-center justify-end gap-2">
                                                            {b.status !== 'approved' && (
                                                                <button
                                                                    onClick={() => handleBookingStatus(b._id, 'approved')}
                                                                    className="h-8 px-3 bg-white text-black text-[9px] font-black uppercase tracking-widest rounded-sm cursor-pointer"
                                                                >
                                                                    Approve
                                                                </button>
                                                            )}
                                                            {b.status === 'pending' && (
                                                                <button
                                                                    onClick={() => handleBookingStatus(b._id, 'rejected')}
                                                                    className="h-8 px-3 border border-white/15 text-gray-300 hover:text-white text-[9px] font-black uppercase tracking-widest rounded-sm cursor-pointer"
                                                                >
                                                                    Reject
                                                                </button>
                                                            )}
                                                            {b.status === 'approved' && (
                                                                <button
                                                                    onClick={() => handleBookingStatus(b._id, 'revoked')}
                                                                    className="h-8 px-3 border border-red-500/30 text-red-400 hover:bg-red-500/10 text-[9px] font-black uppercase tracking-widest rounded-sm cursor-pointer"
                                                                >
                                                                    Revoke
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* REVIEWS TAB */}
                    {activeTab === 'reviews' && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {filteredReviews.length === 0 ? (
                                <div className="col-span-full py-16 text-center border border-dashed border-white/10 rounded-sm text-gray-500 text-xs uppercase tracking-widest">
                                    No Reviews Found
                                </div>
                            ) : (
                                filteredReviews.map((r) => (
                                    <div key={r._id} className="p-5 bg-white/[0.02] border border-white/10 rounded-sm flex flex-col justify-between gap-4">
                                        <div className="space-y-2">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                    <span className="text-sm font-bold text-white">{r.userId?.username || 'Traveler'}</span>
                                                    <span className="text-xs text-gray-500">→ {r.organiserId?.username || 'Organiser'}</span>
                                                </div>
                                                <span className="px-2 py-0.5 bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs font-bold rounded-sm">
                                                    ★ {r.rating}.0
                                                </span>
                                            </div>
                                            <p className="text-[11px] text-emerald-400 font-semibold">{r.tripId?.destination || 'Trip'}</p>
                                            <p className="text-xs text-gray-300 leading-relaxed">{r.comment}</p>
                                        </div>
                                        <div className="flex justify-end pt-3 border-t border-white/5">
                                            <button
                                                onClick={() => handleDeleteReview(r._id)}
                                                className="px-3 h-8 border border-red-500/30 text-red-400 hover:bg-red-500/10 text-[9px] font-black uppercase tracking-widest rounded-sm flex items-center gap-1.5 cursor-pointer"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                                Remove Review
                                            </button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    )}
                </div>
            </main>
        </div>
    );
}

