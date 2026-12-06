import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    LayoutDashboard, Users, Map, MessageSquare,
    CheckCircle, XCircle, Clock, ChevronRight,
    Search, Filter, ExternalLink, Shield,
    Edit, Trash2, Save, UserX, Globe, Plus, Zap, ArrowUpRight, BarChart3, Activity, Bell,
    MapPin, Calendar, Compass, Sliders
} from 'lucide-react';
import api from '../service/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/ui/toast';
import { getTripThumbnail, handleThumbnailError } from '../utils/tripImage';
import { getPaymentLedger } from '../utils/paymentLedger';

const OrganiserDashboard = () => {
    const { user } = useAuth();
    const navigate = useNavigate();
    const { toast } = useToast();
    const [trips, setTrips] = useState([]);
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState('overview');

    // Management State
    const [editingTrip, setEditingTrip] = useState(null);
    const [modalTab, setModalTab] = useState('params'); // 'params' | 'itinerary'
    const [editForm, setEditForm] = useState({
        destination: '',
        budget: '',
        duration: '',
        capacity: '',
        price: '',
        tokenAmount: '',
        terms: '',
        packageNotes: '',
        isBooked: false,
        isPublic: true,
        startDate: '',
        endDate: '',
        itinerary: []
    });

    const fetchOrganiserData = useCallback(async () => {
        setLoading(true);
        try {
            const [tripsRes, requestsRes] = await Promise.all([
                api.get('/organiser/my-managed-trips'),
                api.get('/organiser/join-requests')
            ]);
            setTrips(tripsRes.data);
            setRequests(requestsRes.data.filter(req => req.tripId));
        } catch (err) {
            console.error("Failed to fetch organiser data", err);
            toast({ title: "Signal Failure", description: "Failed to load dashboard data", variant: "destructive" });
        } finally {
            setLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        if (!user) {
            navigate('/login');
            return;
        }
        if (user.role !== 'organiser') {
            toast({ title: "Access Denied", description: "Organiser privileges required to access the tactical panel.", variant: "destructive" });
            navigate('/');
            return;
        }
        fetchOrganiserData();
    }, [user, navigate, fetchOrganiserData, toast]);

    const handleRequestAction = async (requestId, status) => {
        try {
            await api.put(`/organiser/requests/${requestId}/validate`, { status });
            toast({ title: "Authorized", description: `Request ${status} successfully` });
            fetchOrganiserData();
        } catch (err) {
            toast({ title: "Error", description: err.response?.data?.message || "Failed to update request", variant: "destructive" });
        }
    };

    const handleBalanceAction = async (requestId, balanceStatus) => {
        try {
            await api.put(`/organiser/requests/${requestId}/balance`, { balanceStatus });
            toast({
                title: balanceStatus === 'paid' ? "Balance Settled" : "Balance Reverted",
                description: balanceStatus === 'paid' ? "Remaining balance marked as paid." : "Remaining balance marked as unpaid.",
                type: "success"
            });
            fetchOrganiserData();
        } catch (err) {
            toast({ title: "Error", description: err.response?.data?.message || "Failed to update balance status", variant: "destructive" });
        }
    };

    const handleDeleteTrip = async (id) => {
        if (!window.confirm("Terminate this operation? Data will be purged permanently.")) return;
        try {
            await api.delete(`/trips/${id}`);
            toast({ title: "Purged", description: "Trip deleted successfully" });
            fetchOrganiserData();
        } catch {
            toast({ title: "Error", description: "Failed to delete trip", variant: "destructive" });
        }
    };

    const openEditModal = (trip) => {
        setEditingTrip(trip);
        setModalTab('params');

        let initialItinerary = [];
        const rawItinerary = trip.tripData?.itinerary;

        if (Array.isArray(rawItinerary)) {
            initialItinerary = rawItinerary.map((day, idx) => ({
                day: day.day || idx + 1,
                theme: day.theme || '',
                area: day.area || '',
                bestTimeToVisit: day.bestTimeToVisit || '',
                places: (day.places || day.activities || day.plan || []).map(p => ({
                    placeName: p.placeName || p.name || '',
                    details: p.details || p.description || '',
                    visitTime: p.visitTime || p.time || '',
                    duration: p.duration || '2h',
                    ticketPricing: p.ticketPricing || p.estimatedCost || 'Free'
                }))
            }));
        } else if (rawItinerary && typeof rawItinerary === 'object') {
            initialItinerary = Object.entries(rawItinerary)
                .sort((a, b) => parseInt(a[0].replace(/\D/g, '')) - parseInt(b[0].replace(/\D/g, '')))
                .map(([dayKey, details], idx) => ({
                    day: parseInt(dayKey.replace(/\D/g, '')) || idx + 1,
                    theme: details.theme || '',
                    area: details.area || '',
                    bestTimeToVisit: details.bestTimeToVisit || '',
                    places: (details.places || details.activities || details.plan || []).map(p => ({
                        placeName: p.placeName || p.name || '',
                        details: p.details || p.description || '',
                        visitTime: p.visitTime || p.time || '',
                        duration: p.duration || '2h',
                        ticketPricing: p.ticketPricing || p.estimatedCost || 'Free'
                    }))
                }));
        }

        if (initialItinerary.length === 0) {
            initialItinerary = [
                {
                    day: 1,
                    theme: 'Day 1 Exploration',
                    area: trip.destination || '',
                    bestTimeToVisit: 'Morning',
                    places: []
                }
            ];
        }

        setEditForm({
            destination: trip.destination || '',
            budget: trip.budget || 'Standard',
            duration: trip.duration || initialItinerary.length || 1,
            capacity: trip.capacity || 10,
            price: trip.price || 0,
            tokenAmount: trip.tokenAmount || '',
            terms: trip.terms || "",
            packageNotes: trip.packageNotes || "",
            isBooked: trip.isBooked || false,
            isPublic: trip.isPublic !== undefined ? trip.isPublic : true,
            startDate: trip.startDate ? new Date(trip.startDate).toISOString().split('T')[0] : '',
            endDate: trip.endDate ? new Date(trip.endDate).toISOString().split('T')[0] : '',
            itinerary: initialItinerary
        });
    };

    const handleAddDay = () => {
        setEditForm(prev => {
            const nextDayNum = (prev.itinerary || []).length + 1;
            return {
                ...prev,
                duration: Math.max(Number(prev.duration || 0), nextDayNum),
                itinerary: [
                    ...(prev.itinerary || []),
                    {
                        day: nextDayNum,
                        theme: `Day ${nextDayNum} Highlights`,
                        area: prev.destination || '',
                        bestTimeToVisit: 'Morning to Evening',
                        places: []
                    }
                ]
            };
        });
    };

    const handleRemoveDay = (dayIndex) => {
        setEditForm(prev => {
            const updated = (prev.itinerary || [])
                .filter((_, idx) => idx !== dayIndex)
                .map((day, idx) => ({ ...day, day: idx + 1 }));
            return {
                ...prev,
                duration: updated.length || 1,
                itinerary: updated
            };
        });
    };

    const handleDayChange = (dayIndex, field, value) => {
        setEditForm(prev => {
            const updated = [...(prev.itinerary || [])];
            updated[dayIndex] = { ...updated[dayIndex], [field]: value };
            return { ...prev, itinerary: updated };
        });
    };

    const handleAddStop = (dayIndex) => {
        setEditForm(prev => {
            const updated = [...(prev.itinerary || [])];
            const currentPlaces = updated[dayIndex]?.places || [];
            updated[dayIndex] = {
                ...updated[dayIndex],
                places: [
                    ...currentPlaces,
                    {
                        placeName: '',
                        details: '',
                        visitTime: '10:00 AM',
                        duration: '2h',
                        ticketPricing: 'Free'
                    }
                ]
            };
            return { ...prev, itinerary: updated };
        });
    };

    const handleRemoveStop = (dayIndex, stopIndex) => {
        setEditForm(prev => {
            const updated = [...(prev.itinerary || [])];
            const currentPlaces = updated[dayIndex]?.places || [];
            updated[dayIndex] = {
                ...updated[dayIndex],
                places: currentPlaces.filter((_, idx) => idx !== stopIndex)
            };
            return { ...prev, itinerary: updated };
        });
    };

    const handleStopChange = (dayIndex, stopIndex, field, value) => {
        setEditForm(prev => {
            const updated = [...(prev.itinerary || [])];
            const updatedPlaces = [...(updated[dayIndex]?.places || [])];
            updatedPlaces[stopIndex] = {
                ...updatedPlaces[stopIndex],
                [field]: value
            };
            updated[dayIndex] = {
                ...updated[dayIndex],
                places: updatedPlaces
            };
            return { ...prev, itinerary: updated };
        });
    };

    const handleUpdateTrip = async (e) => {
        e.preventDefault();
        try {
            await api.put(`/trips/${editingTrip._id}`, editForm);
            toast({ title: "Synchronized", description: "Trip configuration & itinerary updated successfully" });
            setEditingTrip(null);
            fetchOrganiserData();
        } catch (err) {
            toast({
                title: "Error",
                description: err.response?.data?.message || err.response?.data?.error || "Failed to update trip",
                variant: "destructive"
            });
        }
    };

    if (loading) return (
        <div className="h-[calc(100vh-64px)] flex items-center justify-center bg-[#050505]">
            <div className="flex flex-col items-center gap-4">
                <div className="w-10 h-10 border-t-2 border-white rounded-full animate-spin"></div>
                <span className="font-urbanist font-bold text-[10px] uppercase tracking-[0.4em] text-gray-500">Initializing Control Center</span>
            </div>
        </div>
    );

    return (
        <div className="min-h-screen bg-[#050505] text-white selection:bg-white/20 font-inter flex flex-col lg:flex-row overflow-x-hidden">

            {/* Navigation - Bottom bar on mobile, Sidebar on desktop */}
            <aside className="fixed bottom-0 left-0 right-0 z-50 lg:relative lg:w-64 bg-[#0a0a0a] border-t lg:border-t-0 lg:border-r border-white/5 flex lg:flex-col h-16 lg:h-screen shrink-0 backdrop-blur-xl lg:backdrop-blur-none">
                <div className="flex-1 lg:p-10 flex lg:flex-col items-center lg:items-stretch">
                    <div className="hidden lg:flex lg:items-center gap-3 mb-12">
                        <div className="w-10 h-10 bg-white flex items-center justify-center text-black shrink-0">
                            <Shield className="w-5 h-5" />
                        </div>
                        <div className="overflow-hidden">
                            <h2 className="font-urbanist font-black text-white text-[10px] uppercase tracking-[0.3em] truncate">Command Center</h2>
                            <p className="text-[8px] text-gray-600 font-bold uppercase tracking-[0.2em]">{user?.username}</p>
                        </div>
                    </div>

                    <nav className="flex lg:flex-col flex-1 justify-around lg:justify-start lg:space-y-3">
                        {[
                            { id: 'overview', label: 'Overview', icon: LayoutDashboard },
                            { id: 'trips', label: 'Trips', icon: Map },
                            { id: 'requests', label: 'Signals', icon: Activity },
                            { id: 'chat', label: 'Chat', icon: MessageSquare },
                        ].map((item) => (
                            <button
                                key={item.id}
                                onClick={() => setActiveTab(item.id)}
                                className={`flex flex-col lg:flex-row items-center gap-1 lg:gap-4 p-2 lg:px-4 lg:py-3 transition-all relative group ${activeTab === item.id
                                    ? 'text-white'
                                    : 'text-gray-600 hover:text-gray-400'
                                    }`}
                            >
                                {activeTab === item.id && <div className="absolute top-0 lg:left-0 lg:top-0 lg:bottom-0 h-0.5 lg:h-auto lg:w-1 bg-white left-2 right-2 lg:right-auto" />}
                                <div className="relative">
                                    <item.icon className={`w-5 h-5 transition-transform group-hover:scale-110 ${activeTab === item.id ? 'text-white' : 'text-gray-700'}`} />
                                    {item.id === 'requests' && requests.filter(r => r.status === 'pending').length > 0 && (
                                        <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5 items-center justify-center rounded-none bg-red-500 ring-2 ring-[#0a0a0a] animate-pulse" />
                                    )}
                                </div>
                                <span className="text-[8px] lg:text-[11px] font-black uppercase tracking-[0.2em] lg:tracking-[0.3em]">{item.label}</span>
                            </button>
                        ))}
                    </nav>

                    <div className="hidden lg:block mt-auto">
                        <div className="p-6 bg-white/[0.03] border border-white/5 rounded-sm">
                            <p className="text-[9px] font-black text-gray-600 uppercase tracking-widest mb-4">Quick Deploy</p>
                            <button
                                onClick={() => navigate('/create-trip')}
                                className="w-full h-10 bg-white text-black text-[10px] font-black uppercase tracking-widest hover:bg-gray-200 transition-all flex items-center justify-center gap-2 rounded-sm"
                            >
                                <Plus className="w-3 h-3" />
                                Start Plan
                            </button>
                        </div>
                    </div>
                </div>
            </aside>

            {/* Content Area - Internal Scroll */}
            <main className="flex-1 overflow-x-hidden min-h-screen p-6 lg:p-12 pb-24 lg:pb-12">
                <div className="max-w-[1240px] mx-auto space-y-12">

                    <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-12 border-b border-white/5">
                        <div className="flex flex-col gap-6 flex-1">
                            <div className="flex items-center justify-between w-full">
                                <div className="space-y-4">
                                    <div className="flex items-center gap-2 text-[9px] font-black text-gray-500 uppercase tracking-[0.4em]">
                                        <Activity className="w-3 h-3" /> Dashboard / {activeTab}
                                    </div>
                                    <h1 className="text-[36px] md:text-[56px] font-urbanist font-bold text-white tracking-tighter leading-none">
                                        Tactical <span className="text-gray-600">Planner.</span>
                                    </h1>
                                </div>

                                {/* Mobile Notification Shortcut */}
                                <div className="md:hidden flex items-center gap-3">
                                    {requests.filter(r => r.status === 'pending').length > 0 && (
                                        <div className="flex items-center gap-2 px-3 py-1.5 bg-red-500/10 border border-red-500/20 rounded-full animate-in fade-in zoom-in duration-500">
                                            <Bell className="w-3.5 h-3.5 text-red-500 animate-bounce" />
                                            <span className="text-[10px] font-black text-red-500 uppercase tracking-widest">
                                                {requests.filter(r => r.status === 'pending').length} SIGNAL
                                            </span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <p className="text-gray-500 text-[14px] font-medium max-w-md">Manage itineraries, monitor traveler signals, and execute global operations from one interface.</p>
                        </div>

                        <div className="flex gap-4">
                            <button className="h-10 px-6 border border-white/10 text-white text-[10px] font-black uppercase tracking-widest bg-white/5 hover:bg-white/10 transition-all rounded-sm flex items-center gap-2">
                                <Filter className="w-3 h-3" /> Search Operations
                            </button>
                        </div>
                    </header>

                    {activeTab === 'overview' && (
                        <div className="space-y-12 animate-in fade-in duration-1000">
                            {/* Ultra-Sleek Stats */}
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-8">
                                {[
                                    { label: 'Total Operations', value: trips.length, trend: '+2', icon: Map },
                                    { label: 'Active Signals', value: requests.filter(r => r.status === 'pending').length, trend: 'HIGH', icon: Activity },
                                    { label: 'Verified Nodes', value: requests.filter(r => r.status === 'approved').length, trend: '+12%', icon: Users },
                                    { label: 'Sync Status', value: 'OK', trend: '100%', icon: Shield },
                                ].map((stat, i) => (
                                    <div key={i} className="bg-white/[0.03] p-6 lg:p-8 border border-white/5 rounded-sm group hover:border-white/10 transition-all">
                                        <div className="flex justify-between items-start mb-6">
                                            <stat.icon className="w-4 h-4 text-gray-500 group-hover:text-white transition-colors" />
                                            <span className="text-[8px] font-black text-emerald-500 uppercase tracking-widest">{stat.trend}</span>
                                        </div>
                                        <h3 className="text-[9px] font-black text-gray-600 uppercase tracking-widest mb-1">{stat.label}</h3>
                                        <p className="text-3xl font-urbanist font-bold text-white tracking-tighter">{stat.value}</p>
                                    </div>
                                ))}
                            </div>

                            {/* Feed & Monitor Grid */}
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                                {/* Signals Feed */}
                                <div className="lg:col-span-8 bg-white/[0.02] border border-white/5 rounded-sm overflow-hidden">
                                    <div className="px-8 py-6 border-b border-white/5 flex items-center justify-between">
                                        <h3 className="text-[10px] font-black text-white uppercase tracking-[0.3em]">PRIORITY SIGNALS</h3>
                                        <ArrowUpRight className="w-4 h-4 text-gray-600" />
                                    </div>
                                    <div className="divide-y divide-white/5">
                                        {requests.length > 0 ? requests.slice(0, 4).map((req, idx) => (
                                            <div key={idx} className="p-6 lg:p-8 flex items-center justify-between hover:bg-white/[0.03] transition-all">
                                                <div className="flex items-center gap-6">
                                                    <div className="w-10 h-10 bg-white/5 border border-white/10 flex items-center justify-center text-xs font-black text-gray-400">
                                                        {req.userId?.username?.[0]?.toUpperCase()}
                                                    </div>
                                                    <div>
                                                        <h4 className="text-[13px] font-bold text-white">{req.userId?.username}</h4>
                                                        <p className="text-[9px] font-black text-gray-600 uppercase tracking-widest mt-0.5">TARGET: {req.tripId?.destination}</p>
                                                        <p className={`text-[9px] font-black uppercase tracking-widest mt-0.5 ${
                                                            req.paymentStatus === 'refunded' || req.status === 'rejected' || req.status === 'revoked'
                                                                ? 'text-sky-400'
                                                                : 'text-emerald-400'
                                                        }`}>
                                                            TOKEN DEPOSIT: ₹{req.tokenAmount ? req.tokenAmount.toLocaleString('en-IN') : '2,000'} ({req.paymentStatus === 'refunded' || req.status === 'rejected' || req.status === 'revoked' ? 'REFUNDED' : 'PAID'})
                                                        </p>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-3">
                                                    {req.status === 'pending' ? (
                                                        <div className="flex items-center gap-2">
                                                            <button
                                                                onClick={() => handleRequestAction(req._id, 'approved')}
                                                                className="h-8 px-4 bg-white text-black text-[9px] font-black uppercase tracking-widest hover:bg-gray-200 transition-all rounded-sm"
                                                            >
                                                                AUTH
                                                            </button>
                                                            <button
                                                                onClick={() => handleRequestAction(req._id, 'rejected')}
                                                                className="h-8 px-4 bg-transparent border border-white/10 text-gray-500 text-[9px] font-black uppercase tracking-widest hover:text-white transition-all rounded-sm"
                                                            >
                                                                DROP
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <span className={`text-[8px] font-black uppercase tracking-widest ${req.status === 'approved' ? 'text-emerald-500' : 'text-red-500'}`}>
                                                            {req.status}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        )) : (
                                            <div className="py-20 text-center opacity-30">
                                                <p className="text-[9px] font-black uppercase tracking-[0.5em]">System Idle</p>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Active Operations Monitor */}
                                <div className="lg:col-span-4 space-y-4">
                                    <div className="p-8 bg-white text-black rounded-sm h-full flex flex-col justify-between group cursor-pointer hover:bg-gray-200 transition-all" onClick={() => setActiveTab('trips')}>
                                        <div className="space-y-4">
                                            <BarChart3 className="w-6 h-6" />
                                            <h3 className="text-[14px] font-black uppercase tracking-[0.2em] leading-tight">Monitor Active Operations</h3>
                                        </div>
                                        <div className="flex items-end justify-between pt-12">
                                            <span className="text-[48px] font-urbanist font-bold leading-none">{trips.length}</span>
                                            <ArrowUpRight className="w-8 h-8 opacity-20 group-hover:opacity-100 transition-opacity" />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === 'trips' && (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-in fade-in duration-700">
                            {trips.length > 0 ? trips.map((trip) => (
                                <div key={trip._id} className="bg-white/[0.02] border border-white/5 rounded-sm overflow-hidden group hover:border-white/20 transition-all">
                                    <div className="h-40 relative bg-black/50 overflow-hidden">
                                        <img
                                            src={getTripThumbnail(trip)}
                                            alt={trip.destination}
                                            className="w-full h-full object-cover opacity-80 group-hover:opacity-100 group-hover:scale-105 transition-all duration-700"
                                            onError={(e) => handleThumbnailError(e, trip)}
                                        />
                                        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0a]/80 via-transparent to-transparent pointer-events-none" />
                                        <div className="absolute top-4 left-4 px-3 py-1 bg-black/50 backdrop-blur-md rounded-sm text-[8px] font-black uppercase tracking-widest text-white border border-white/10">
                                            {trip.duration} DAYS
                                        </div>
                                    </div>
                                    <div className="p-6 space-y-6">
                                        <div>
                                            <h3 className="text-xl font-urbanist font-bold text-white tracking-widest uppercase mb-1">{trip.destination}</h3>
                                            <p className="text-[9px] font-black text-gray-500 uppercase tracking-widest">{trip.budget} BUDGET / {trip.price > 0 ? `₹${trip.price}` : 'VARIABLE'}</p>
                                        </div>
                                        <div className="flex justify-between items-center pt-6 border-t border-white/5">
                                            <div className="flex -space-x-2">
                                                {requests.filter(r => r.tripId?._id === trip._id && r.status === 'approved').slice(0, 3).map((r, i) => (
                                                    <div key={i} className="w-8 h-8 bg-white border border-black flex items-center justify-center text-black text-[9px] font-black">
                                                        {r.userId?.username?.[0]?.toUpperCase()}
                                                    </div>
                                                ))}
                                            </div>
                                            <div className="flex gap-2">
                                                <button onClick={() => navigate(`/view-trip/${trip._id}`)} className="p-2 bg-white/5 hover:bg-white text-gray-500 hover:text-black transition-all rounded-sm" title="View Trip">
                                                    <ArrowUpRight className="w-4 h-4" />
                                                </button>
                                                <button onClick={() => openEditModal(trip)} className="p-2 bg-white/5 hover:bg-white text-gray-500 hover:text-black transition-all rounded-sm" title="Edit Trip">
                                                    <Edit className="w-4 h-4" />
                                                </button>
                                                <button onClick={() => handleDeleteTrip(trip._id)} className="p-2 bg-white/5 hover:bg-red-500 hover:text-white text-gray-500 transition-all rounded-sm" title="Delete Trip">
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )) : (
                                <div className="col-span-full py-24 text-center border-2 border-dashed border-white/5 opacity-20">
                                    <p className="text-[12px] font-black uppercase tracking-[0.5em]">No Managed Operations</p>
                                </div>
                            )}
                        </div>
                    )}

                    {activeTab === 'requests' && (
                        <div className="bg-white/[0.02] border border-white/5 rounded-sm overflow-hidden animate-in fade-in duration-700">
                            <div className="p-8 border-b border-white/5">
                                <h3 className="text-[12px] font-black text-white uppercase tracking-[0.4em]">AUTH SIGNAL TERMINAL</h3>
                            </div>
                            <div className="overflow-x-auto overflow-y-hidden">
                                <table className="w-full text-left">
                                    <thead className="bg-white/[0.03]">
                                        <tr>
                                            <th className="px-8 py-4 text-[9px] font-black text-gray-500 uppercase tracking-[0.2em]">NODE IDENTITY</th>
                                            <th className="px-8 py-4 text-[9px] font-black text-gray-500 uppercase tracking-[0.2em]">DESTINATION & LEDGER</th>
                                            <th className="px-8 py-4 text-[9px] font-black text-gray-500 uppercase tracking-[0.2em]">STATUS</th>
                                            <th className="px-8 py-4 text-[9px] font-black text-gray-500 uppercase tracking-[0.2em] text-right">EXECUTION</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-white/5">
                                        {requests.map((req) => {
                                            const ledger = getPaymentLedger(req, req.tripId);
                                            return (
                                            <tr key={req._id} className="hover:bg-white/[0.02] transition-colors">
                                                <td className="px-8 py-6">
                                                    <div className="flex items-center gap-4">
                                                        <div className="w-10 h-10 bg-white/5 border border-white/10 flex items-center justify-center text-xs font-black text-gray-400">
                                                            {req.userId?.username?.[0]?.toUpperCase()}
                                                        </div>
                                                        <div className="text-[12px] font-bold">{req.userId?.username}</div>
                                                    </div>
                                                </td>
                                                <td className="px-8 py-6">
                                                    <div className="text-[11px] font-black uppercase tracking-wider">{req.tripId?.destination}</div>
                                                    <div className={`text-[9px] font-black uppercase tracking-widest mt-1 ${
                                                        ledger.isRefunded ? 'text-sky-400' : 'text-emerald-400'
                                                    }`}>
                                                        Token: ₹{(ledger.tokenPaid || 2000).toLocaleString('en-IN')} ({ledger.isRefunded ? 'Refunded' : 'Paid'})
                                                    </div>
                                                    {!ledger.isRefunded && ledger.isFixedPrice && (
                                                        <div className={`text-[9px] font-black uppercase tracking-widest mt-0.5 ${
                                                            ledger.isBalancePaid ? 'text-emerald-400' : 'text-amber-400'
                                                        }`}>
                                                            Balance: ₹{ledger.remainingBalance.toLocaleString('en-IN')} ({ledger.isBalancePaid ? 'Settled' : 'Due'})
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="px-8 py-6 text-[9px] font-black uppercase tracking-widest">
                                                    <span className={
                                                        req.status === 'approved' ? 'text-emerald-500' :
                                                        req.status === 'rejected' || req.status === 'revoked' ? 'text-red-400' :
                                                        'text-amber-500'
                                                    }>{req.status}</span>
                                                </td>
                                                <td className="px-8 py-6 text-right">
                                                    {req.status === 'pending' ? (
                                                        <div className="flex items-center justify-end gap-2">
                                                            <button onClick={() => handleRequestAction(req._id, 'approved')} className="h-8 px-5 bg-white text-black text-[9px] font-black uppercase tracking-widest rounded-sm">AUTHORIZE</button>
                                                            <button onClick={() => handleRequestAction(req._id, 'rejected')} className="h-8 px-5 bg-transparent border border-white/10 text-gray-500 text-[9px] font-black uppercase tracking-widest rounded-sm">REJECT</button>
                                                        </div>
                                                    ) : req.status === 'approved' ? (
                                                        <div className="flex items-center justify-end gap-2 flex-wrap">
                                                            {ledger.isFixedPrice && !ledger.isBalancePaid && (
                                                                <>
                                                                    <button
                                                                        onClick={() => handleBalanceAction(req._id, 'paid')}
                                                                        className="h-8 px-3 bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500 hover:text-black text-[9px] font-black uppercase tracking-widest rounded-sm transition-all"
                                                                    >
                                                                        Mark Paid
                                                                    </button>
                                                                    <button
                                                                        onClick={() => navigate(`/chat?tripId=${req.tripId._id}&dm=${req.userId?._id}`)}
                                                                        className="h-8 px-3 bg-white/5 border border-white/10 text-gray-300 hover:text-white text-[9px] font-black uppercase tracking-widest rounded-sm transition-all"
                                                                        title="Remind in Private DM"
                                                                    >
                                                                        DM
                                                                    </button>
                                                                </>
                                                            )}
                                                            {ledger.isFixedPrice && ledger.isBalancePaid && req.balanceStatus === 'paid' && (
                                                                <button
                                                                    onClick={() => handleBalanceAction(req._id, 'unpaid')}
                                                                    className="h-8 px-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-[9px] font-black uppercase tracking-widest rounded-sm"
                                                                    title="Click to revert to unpaid"
                                                                >
                                                                    Settled ✓
                                                                </button>
                                                            )}
                                                            <button onClick={() => handleRequestAction(req._id, 'revoked')} className="h-8 px-3 text-[9px] font-black text-red-500 uppercase tracking-widest hover:text-red-400">PURGE</button>
                                                        </div>
                                                    ) : (
                                                        <span className="text-[9px] font-black text-sky-400 uppercase tracking-widest">Token Refunded</span>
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

                    {activeTab === 'chat' && (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-in fade-in duration-700">
                            {trips.map((trip) => (
                                <div key={trip._id} onClick={() => navigate(`/chat?tripId=${trip._id}`)} className="bg-white/[0.02] border border-white/5 p-8 rounded-sm hover:border-white/20 hover:bg-white/[0.03] transition-all cursor-pointer group">
                                    <div className="w-12 h-12 bg-white flex items-center justify-center text-black mb-6 group-hover:scale-110 transition-transform">
                                        <MessageSquare className="w-5 h-5" />
                                    </div>
                                    <h4 className="text-xl font-urbanist font-bold text-white uppercase tracking-widest mb-2">{trip.destination}</h4>
                                    <div className="flex items-center gap-2 mb-8">
                                        <div className="w-1.5 h-1.5 bg-emerald-500 rounded-none animate-pulse" />
                                        <span className="text-[9px] font-black text-emerald-500 uppercase tracking-widest">ENCRYPTED FEED</span>
                                    </div>
                                    <button className="flex items-center gap-2 text-[10px] font-black text-gray-600 group-hover:text-white uppercase tracking-[0.2em] transition-all">
                                        ENTER FREQUENCY <ArrowUpRight className="w-3 h-3" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </main >

            {/* Tabbed Modal: General Parameters & Itinerary Management */}
            {
                editingTrip && (
                    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md animate-in fade-in duration-300">
                        <div className="bg-[#0a0a0a] w-full max-w-4xl max-h-[90vh] border border-white/10 rounded-sm flex flex-col shadow-2xl overflow-hidden">
                            
                            {/* Modal Header */}
                            <header className="flex justify-between items-center px-6 py-4 border-b border-white/10 bg-white/[0.02] shrink-0">
                                <div>
                                    <h3 className="text-[12px] font-black text-white uppercase tracking-[0.3em] flex items-center gap-2">
                                        <Shield className="w-4 h-4 text-white" />
                                        TRIP CONTROL & ITINERARY CONFIG
                                    </h3>
                                    <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest mt-0.5">
                                        {editForm.destination || 'Managed Operation'} • {editForm.itinerary?.length || 0} Days Configured
                                    </p>
                                </div>
                                <button 
                                    onClick={() => setEditingTrip(null)}
                                    className="text-gray-500 hover:text-white transition-colors"
                                    type="button"
                                >
                                    <XCircle className="w-6 h-6" />
                                </button>
                            </header>

                            {/* Navigation Tabs */}
                            <div className="flex border-b border-white/10 bg-black/40 px-6 shrink-0 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setModalTab('params')}
                                    className={`py-3 px-4 text-[10px] font-black uppercase tracking-widest border-b-2 transition-all flex items-center gap-2 ${
                                        modalTab === 'params'
                                            ? 'border-white text-white bg-white/5'
                                            : 'border-transparent text-gray-500 hover:text-gray-300'
                                    }`}
                                >
                                    <Sliders className="w-3.5 h-3.5" />
                                    General Parameters
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setModalTab('itinerary')}
                                    className={`py-3 px-4 text-[10px] font-black uppercase tracking-widest border-b-2 transition-all flex items-center gap-2 ${
                                        modalTab === 'itinerary'
                                            ? 'border-white text-white bg-white/5'
                                            : 'border-transparent text-gray-500 hover:text-gray-300'
                                    }`}
                                >
                                    <MapPin className="w-3.5 h-3.5" />
                                    Itinerary Timeline ({editForm.itinerary?.length || 0} Days)
                                </button>
                            </div>

                            {/* Form Body - Scrollable */}
                            <form onSubmit={handleUpdateTrip} className="flex flex-col flex-1 overflow-hidden">
                                <div className="p-6 md:p-8 overflow-y-auto flex-1 space-y-6">
                                    {modalTab === 'params' && (
                                        <div className="space-y-6 animate-in fade-in duration-200">
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                                <div className="space-y-2">
                                                    <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest">Destination ID / Title</label>
                                                    <input
                                                        value={editForm.destination}
                                                        onChange={(e) => setEditForm({ ...editForm, destination: e.target.value })}
                                                        className="w-full h-11 bg-white/5 border border-white/10 rounded-sm px-4 text-xs font-bold text-white outline-none focus:border-white/30"
                                                        placeholder="e.g. Manali, Himachal Pradesh"
                                                    />
                                                </div>
                                                <div className="space-y-2">
                                                    <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest">Full Trip Price (₹)</label>
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        value={editForm.price}
                                                        onChange={(e) => setEditForm({ ...editForm, price: e.target.value })}
                                                        className="w-full h-11 bg-white/5 border border-white/10 rounded-sm px-4 text-xs font-bold text-white outline-none focus:border-white/30"
                                                        placeholder="e.g. 15000"
                                                    />
                                                </div>
                                                <div className="space-y-2">
                                                    <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest">
                                                        Custom Token Amount (₹, Optional)
                                                    </label>
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        value={editForm.tokenAmount}
                                                        onChange={(e) => setEditForm({ ...editForm, tokenAmount: e.target.value })}
                                                        className="w-full h-11 bg-white/5 border border-white/10 rounded-sm px-4 text-xs font-bold text-white outline-none focus:border-white/30"
                                                        placeholder="Leave blank for auto (10% / tier)"
                                                    />
                                                </div>
                                                <div className="space-y-2">
                                                    <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest">Duration (Days)</label>
                                                    <input
                                                        type="number"
                                                        value={editForm.duration}
                                                        onChange={(e) => setEditForm({ ...editForm, duration: e.target.value })}
                                                        className="w-full h-11 bg-white/5 border border-white/10 rounded-sm px-4 text-xs font-bold text-white outline-none focus:border-white/30"
                                                        placeholder="3"
                                                    />
                                                </div>
                                                <div className="space-y-2">
                                                    <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest">Max Capacity (Members)</label>
                                                    <input
                                                        type="number"
                                                        value={editForm.capacity}
                                                        onChange={(e) => setEditForm({ ...editForm, capacity: e.target.value })}
                                                        className="w-full h-11 bg-white/5 border border-white/10 rounded-sm px-4 text-xs font-bold text-white outline-none focus:border-white/30"
                                                        placeholder="10"
                                                    />
                                                </div>
                                                <div className="space-y-2">
                                                    <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest">Budget Tier (For Tiered Token Rule)</label>
                                                    <select
                                                        value={editForm.budget}
                                                        onChange={(e) => setEditForm({ ...editForm, budget: e.target.value })}
                                                        className="w-full h-11 bg-[#111] border border-white/10 rounded-sm px-4 text-xs font-bold text-white outline-none focus:border-white/30"
                                                    >
                                                        <option value="Cheap">Cheap (₹1,000 Token Rule)</option>
                                                        <option value="Standard">Standard (₹2,000 Token Rule)</option>
                                                        <option value="Luxury">Luxury (₹5,000 Token Rule)</option>
                                                    </select>
                                                </div>
                                                <div className="space-y-2">
                                                    <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest">Start Date</label>
                                                    <input
                                                        type="date"
                                                        value={editForm.startDate}
                                                        onChange={(e) => setEditForm({ ...editForm, startDate: e.target.value })}
                                                        className="w-full h-11 bg-white/5 border border-white/10 rounded-sm px-4 text-xs font-bold text-white outline-none focus:border-white/30"
                                                    />
                                                </div>
                                            </div>

                                            <div className="space-y-2">
                                                <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest">Terms & Safety Guidelines</label>
                                                <textarea
                                                    rows={2}
                                                    value={editForm.terms}
                                                    onChange={(e) => setEditForm({ ...editForm, terms: e.target.value })}
                                                    className="w-full bg-white/5 border border-white/10 rounded-sm p-3.5 text-xs font-medium text-white outline-none focus:border-white/30 resize-none"
                                                    placeholder="Trip safety guidelines and expectations..."
                                                />
                                            </div>

                                            <div className="space-y-2">
                                                <label className="text-[9px] font-black text-gray-500 uppercase tracking-widest">Package Inclusions & Notes</label>
                                                <textarea
                                                    rows={2}
                                                    value={editForm.packageNotes}
                                                    onChange={(e) => setEditForm({ ...editForm, packageNotes: e.target.value })}
                                                    className="w-full bg-white/5 border border-white/10 rounded-sm p-3.5 text-xs font-medium text-white outline-none focus:border-white/30 resize-none"
                                                    placeholder="Included meals, transport, gear..."
                                                />
                                            </div>

                                            <div className="p-4 bg-white/[0.02] border border-white/5 flex items-center gap-4 rounded-sm">
                                                <input
                                                    type="checkbox"
                                                    id="ebooked"
                                                    checked={editForm.isBooked}
                                                    onChange={(e) => setEditForm({ ...editForm, isBooked: e.target.checked })}
                                                    className="w-4 h-4 accent-white shrink-0 cursor-pointer"
                                                />
                                                <label htmlFor="ebooked" className="text-[10px] font-black text-white uppercase tracking-widest cursor-pointer">
                                                    Mark Operation as Finalized / Sold Out
                                                </label>
                                            </div>
                                        </div>
                                    )}

                                    {modalTab === 'itinerary' && (
                                        <div className="space-y-6 animate-in fade-in duration-200">
                                            <div className="flex items-center justify-between pb-4 border-b border-white/10">
                                                <div>
                                                    <h4 className="text-[11px] font-black text-white uppercase tracking-[0.2em]">DAY-BY-DAY TIMELINE</h4>
                                                    <p className="text-[9px] text-gray-500 font-bold uppercase tracking-wider mt-0.5">Configure daily themes, sightseeing stops, visiting hours, and costs</p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={handleAddDay}
                                                    className="flex items-center gap-2 px-3.5 py-2 bg-white text-black text-[9px] font-black uppercase tracking-widest hover:bg-gray-200 transition-all rounded-sm active:scale-95"
                                                >
                                                    <Plus className="w-3.5 h-3.5" />
                                                    Add Day
                                                </button>
                                            </div>

                                            {(!editForm.itinerary || editForm.itinerary.length === 0) ? (
                                                <div className="py-16 text-center border border-dashed border-white/10 rounded-sm">
                                                    <Compass className="w-8 h-8 text-gray-600 mx-auto mb-3" />
                                                    <p className="text-[11px] font-black uppercase tracking-widest text-gray-400">No Days in Itinerary</p>
                                                    <button
                                                        type="button"
                                                        onClick={handleAddDay}
                                                        className="mt-4 px-4 py-2 bg-white/10 hover:bg-white text-white hover:text-black text-[9px] font-black uppercase tracking-widest rounded-sm transition-all"
                                                    >
                                                        + Initialize Day 1
                                                    </button>
                                                </div>
                                            ) : (
                                                <div className="space-y-6">
                                                    {editForm.itinerary.map((dayPlan, dayIdx) => (
                                                        <div key={dayIdx} className="bg-white/[0.02] border border-white/10 rounded-sm p-5 space-y-4">
                                                            {/* Day Header Row */}
                                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/5">
                                                                <div className="flex items-center gap-3">
                                                                    <span className="w-8 h-8 bg-white/10 border border-white/20 text-white flex items-center justify-center text-xs font-black rounded-sm shrink-0">
                                                                        D{dayPlan.day || dayIdx + 1}
                                                                    </span>
                                                                    <span className="text-[10px] font-black uppercase tracking-widest text-white">
                                                                        Day {dayPlan.day || dayIdx + 1}
                                                                    </span>
                                                                </div>

                                                                <div className="flex items-center gap-2">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleAddStop(dayIdx)}
                                                                        className="flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white hover:text-black text-white text-[9px] font-black uppercase tracking-widest rounded-sm transition-all"
                                                                    >
                                                                        <Plus className="w-3 h-3" />
                                                                        Add Stop
                                                                    </button>
                                                                    {editForm.itinerary.length > 1 && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleRemoveDay(dayIdx)}
                                                                            className="p-1.5 text-gray-500 hover:text-red-400 hover:bg-red-500/10 rounded-sm transition-all"
                                                                            title="Delete Day"
                                                                        >
                                                                            <Trash2 className="w-4 h-4" />
                                                                        </button>
                                                                    )}
                                                                </div>
                                                            </div>

                                                            {/* Day Metadata (Theme & Area) */}
                                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                                <div>
                                                                    <label className="text-[8px] font-black uppercase tracking-widest text-gray-500 block mb-1">Theme / Focus</label>
                                                                    <input
                                                                        value={dayPlan.theme || ''}
                                                                        onChange={(e) => handleDayChange(dayIdx, 'theme', e.target.value)}
                                                                        placeholder="e.g. Heritage & Cultural Highlights"
                                                                        className="w-full h-9 bg-black/40 border border-white/10 rounded-sm px-3 text-xs font-medium text-white outline-none focus:border-white/30"
                                                                    />
                                                                </div>
                                                                <div>
                                                                    <label className="text-[8px] font-black uppercase tracking-widest text-gray-500 block mb-1">Target Area / Sector</label>
                                                                    <input
                                                                        value={dayPlan.area || ''}
                                                                        onChange={(e) => handleDayChange(dayIdx, 'area', e.target.value)}
                                                                        placeholder="e.g. Old Town / Mountain Pass"
                                                                        className="w-full h-9 bg-black/40 border border-white/10 rounded-sm px-3 text-xs font-medium text-white outline-none focus:border-white/30"
                                                                    />
                                                                </div>
                                                            </div>

                                                            {/* Stops / Places */}
                                                            <div className="space-y-3 pt-2">
                                                                <div className="flex items-center justify-between">
                                                                    <span className="text-[8px] font-black uppercase tracking-widest text-gray-400">
                                                                        Planned Stops ({dayPlan.places?.length || 0})
                                                                    </span>
                                                                </div>

                                                                {(!dayPlan.places || dayPlan.places.length === 0) ? (
                                                                    <div className="py-6 text-center border border-dashed border-white/5 rounded-sm bg-black/20">
                                                                        <p className="text-[9px] font-bold uppercase tracking-widest text-gray-600">No stops configured for this day</p>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleAddStop(dayIdx)}
                                                                            className="mt-2 text-[9px] font-black text-gray-400 hover:text-white uppercase tracking-wider inline-flex items-center gap-1"
                                                                        >
                                                                            <Plus className="w-3 h-3" /> Add First Stop
                                                                        </button>
                                                                    </div>
                                                                ) : (
                                                                    dayPlan.places.map((place, stopIdx) => (
                                                                        <div key={stopIdx} className="bg-black/40 border border-white/5 rounded-sm p-3.5 space-y-2.5 hover:border-white/15 transition-all">
                                                                            <div className="flex items-center justify-between gap-2">
                                                                                <span className="text-[9px] font-black text-gray-500 uppercase tracking-widest">
                                                                                    Stop #{stopIdx + 1}
                                                                                </span>
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => handleRemoveStop(dayIdx, stopIdx)}
                                                                                    className="text-gray-600 hover:text-red-400 transition-colors p-1"
                                                                                    title="Remove Stop"
                                                                                >
                                                                                    <Trash2 className="w-3.5 h-3.5" />
                                                                                </button>
                                                                            </div>

                                                                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                                                                                <div className="sm:col-span-2">
                                                                                    <input
                                                                                        value={place.placeName || ''}
                                                                                        onChange={(e) => handleStopChange(dayIdx, stopIdx, 'placeName', e.target.value)}
                                                                                        placeholder="Stop / Landmark Name"
                                                                                        className="w-full h-8 bg-white/5 border border-white/10 rounded-sm px-2.5 text-xs font-bold text-white outline-none focus:border-white/30"
                                                                                    />
                                                                                </div>
                                                                                <div>
                                                                                    <input
                                                                                        value={place.visitTime || ''}
                                                                                        onChange={(e) => handleStopChange(dayIdx, stopIdx, 'visitTime', e.target.value)}
                                                                                        placeholder="Time (e.g. 09:30 AM)"
                                                                                        className="w-full h-8 bg-white/5 border border-white/10 rounded-sm px-2.5 text-[11px] font-medium text-white outline-none focus:border-white/30"
                                                                                    />
                                                                                </div>
                                                                                <div>
                                                                                    <input
                                                                                        value={place.ticketPricing || ''}
                                                                                        onChange={(e) => handleStopChange(dayIdx, stopIdx, 'ticketPricing', e.target.value)}
                                                                                        placeholder="Cost (e.g. ₹200 or Free)"
                                                                                        className="w-full h-8 bg-white/5 border border-white/10 rounded-sm px-2.5 text-[11px] font-medium text-white outline-none focus:border-white/30"
                                                                                    />
                                                                                </div>
                                                                            </div>

                                                                            <div>
                                                                                <input
                                                                                    value={place.details || ''}
                                                                                    onChange={(e) => handleStopChange(dayIdx, stopIdx, 'details', e.target.value)}
                                                                                    placeholder="Short description or activity details..."
                                                                                    className="w-full h-8 bg-white/5 border border-white/10 rounded-sm px-2.5 text-[11px] text-gray-300 outline-none focus:border-white/30 font-medium"
                                                                                />
                                                                            </div>
                                                                        </div>
                                                                    ))
                                                                )}
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {/* Modal Footer */}
                                <footer className="px-6 py-4 border-t border-white/10 bg-white/[0.02] flex items-center justify-between shrink-0 gap-4">
                                    <button
                                        type="button"
                                        onClick={() => setEditingTrip(null)}
                                        className="px-5 h-11 border border-white/10 text-gray-400 hover:text-white text-[10px] font-black uppercase tracking-widest rounded-sm transition-all"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className="px-6 h-11 bg-white text-black text-[10px] font-black uppercase tracking-widest hover:bg-gray-200 transition-all rounded-sm flex items-center gap-2 active:scale-95"
                                    >
                                        <Save className="w-3.5 h-3.5" />
                                        Save Changes & Itinerary
                                    </button>
                                </footer>
                            </form>
                        </div>
                    </div>
                )
            }
        </div >
    );
};

export default OrganiserDashboard;
