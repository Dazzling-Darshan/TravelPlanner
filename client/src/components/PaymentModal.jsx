import React, { useState } from 'react';
import { CreditCard, Lock, CheckCircle, Loader2 } from 'lucide-react';
import { Button } from './ui/button';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from "./ui/dialog";

const PaymentModal = ({ isOpen, onClose, onSuccess, amount, itemName, tokenDetails, fullPrice }) => {
    const [loading, setLoading] = useState(false);
    const [step, setStep] = useState('payment'); // payment, processing, success

    const handlePayment = async () => {
        setLoading(true);
        setStep('processing');

        // Simulate API call
        await new Promise(resolve => setTimeout(resolve, 2000));

        setLoading(false);
        setStep('success');

        // Wait a moment before closing/callback
        setTimeout(() => {
            onSuccess();
            setStep('payment');
        }, 1500);
    };

    const displayAmount = typeof amount === 'number'
        ? amount.toLocaleString('en-IN')
        : String(amount || '2,000').replace(/[^\d,]/g, '');

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="sm:max-w-md bg-[#0a0a0a] text-white border border-white/10 shadow-2xl">
                <DialogHeader>
                    <div className="flex justify-between items-center">
                        <DialogTitle className="text-xl font-urbanist font-bold text-white">
                            {step === 'success' ? 'Deposit Authorized!' : 'Reserve Slot (Token Deposit)'}
                        </DialogTitle>
                    </div>
                </DialogHeader>

                <div className="p-2 sm:p-4">
                    {step === 'payment' && (
                        <div className="space-y-6">
                            <div className="bg-white/5 border border-white/10 p-4 rounded-xl space-y-3">
                                <div className="flex justify-between items-center text-sm text-gray-400">
                                    <span>Target Adventure:</span>
                                    <span className="font-semibold text-white truncate max-w-[200px]">{itemName}</span>
                                </div>

                                {tokenDetails?.label && (
                                    <div className="flex justify-between items-center text-xs">
                                        <span className="text-gray-400">Deposit Type:</span>
                                        <span className="px-2 py-0.5 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded font-semibold text-[11px]">
                                            {tokenDetails.label}
                                        </span>
                                    </div>
                                )}

                                {fullPrice && (
                                    <div className="flex justify-between items-center text-xs text-gray-400">
                                        <span>Full Package Price:</span>
                                        <span className="text-gray-200 font-semibold">₹{fullPrice}</span>
                                    </div>
                                )}

                                <div className="flex justify-between items-baseline text-lg font-bold text-white pt-3 border-t border-white/10">
                                    <div className="flex flex-col">
                                        <span>Token Commitment:</span>
                                        <span className="text-[10px] text-gray-400 font-normal">Seat reservation deposit</span>
                                    </div>
                                    <span className="text-2xl font-urbanist font-black text-emerald-400">₹{displayAmount}</span>
                                </div>
                            </div>

                            <div className="p-3 bg-white/[0.03] border border-white/5 rounded-lg text-[11px] text-gray-400 leading-relaxed">
                                💡 <strong className="text-gray-300">Smart Commitment Protocol:</strong> This token locks your seat for host verification. If your application is rejected or cancelled, the deposit is eligible for full refund.
                            </div>

                            <div className="space-y-3">
                                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Payment Method (Simulated)</p>
                                <div className="border border-white/10 hover:border-white/30 rounded-xl p-3 flex items-center gap-3 transition-all bg-black/40">
                                    <div className="w-10 h-6 bg-white text-black rounded flex items-center justify-center text-[9px] font-black">VISA</div>
                                    <div className="flex-1">
                                        <p className="text-xs font-semibold text-white">•••• •••• •••• 4242</p>
                                        <p className="text-[10px] text-gray-500">Exp: 12/28 • Verified Traveler</p>
                                    </div>
                                    <CheckCircle className="w-4 h-4 text-emerald-400" />
                                </div>
                            </div>

                            <Button
                                onClick={handlePayment}
                                disabled={loading}
                                className="w-full h-12 text-base font-bold bg-white text-black hover:bg-gray-200 rounded-xl shadow-lg transition-all"
                            >
                                <CreditCard className="w-4 h-4 mr-2" />
                                Pay ₹{displayAmount} Token Deposit
                            </Button>

                            <div className="flex items-center justify-center gap-2 text-[11px] text-gray-500">
                                <Lock className="w-3 h-3 text-emerald-500" />
                                256-bit Encrypted Mock Gateway
                            </div>
                        </div>
                    )}

                    {step === 'processing' && (
                        <div className="py-10 text-center space-y-4">
                            <Loader2 className="w-14 h-14 animate-spin text-white mx-auto" />
                            <h3 className="text-lg font-urbanist font-bold text-white">Authorizing Deposit...</h3>
                            <p className="text-gray-400 text-xs">Locking token commitment for organiser review.</p>
                        </div>
                    )}

                    {step === 'success' && (
                        <div className="py-10 text-center space-y-4">
                            <div className="w-16 h-16 bg-emerald-500/10 border border-emerald-500/30 rounded-full flex items-center justify-center mx-auto animate-bounce">
                                <CheckCircle className="w-8 h-8 text-emerald-400" />
                            </div>
                            <h3 className="text-lg font-urbanist font-bold text-white">Token Deposit Confirmed!</h3>
                            <p className="text-gray-400 text-xs">Request transmitted to organiser command center.</p>
                        </div>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
};

export default PaymentModal;
