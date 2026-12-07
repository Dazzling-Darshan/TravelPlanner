import React, { useState, useContext } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import api from "../service/api";
import { AuthContext } from "../context/AuthContext";
import { useToast } from "./ui/toast";

const loadGoogleScript = () =>
    new Promise((resolve, reject) => {
        if (document.getElementById("google-gsi-sdk")) {
            resolve();
            return;
        }
        const script = document.createElement("script");
        script.id = "google-gsi-sdk";
        script.src = "https://accounts.google.com/gsi/client";
        script.async = true;
        script.defer = true;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error("Failed to load Google Sign-In SDK"));
        document.body.appendChild(script);
    });

export default function OAuthButtons({ role = "user", mode = "login" }) {
    const { dispatch } = useContext(AuthContext);
    const navigate = useNavigate();
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);

    const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();

    const handleGoogleClick = async () => {
        if (!googleClientId) {
            toast({
                title: "Google Login Not Configured",
                description: "Add VITE_GOOGLE_CLIENT_ID in client/.env and restart the Vite dev server.",
                variant: "destructive",
            });
            return;
        }

        setLoading(true);
        try {
            await loadGoogleScript();

            if (!window.google?.accounts?.oauth2) {
                throw new Error("Google Sign-In SDK did not initialize.");
            }

            const tokenClient = window.google.accounts.oauth2.initTokenClient({
                client_id: googleClientId,
                scope: "openid email profile",
                callback: async (tokenResponse) => {
                    if (tokenResponse?.error || !tokenResponse?.access_token) {
                        setLoading(false);
                        toast({
                            title: "Google Sign-In Cancelled",
                            description: tokenResponse?.error_description || "Authorization was not completed.",
                            variant: "destructive",
                        });
                        return;
                    }
                    try {
                        const res = await api.post("/auth/google", {
                            accessToken: tokenResponse.access_token,
                            role,
                        });
                        const user = res.data.user;
                        dispatch({ type: "LOGIN_SUCCESS", payload: user });
                        toast({
                            title: mode === "register" ? "Account Ready" : "Welcome Back",
                            description: `Signed in as ${user.username}`,
                            type: "success",
                        });
                        navigate(user.role === "organiser" ? "/organiser" : "/");
                    } catch (err) {
                        toast({
                            title: "Google Login Failed",
                            description: err.response?.data?.message || "Could not verify Google account.",
                            variant: "destructive",
                        });
                    } finally {
                        setLoading(false);
                    }
                },
            });

            tokenClient.requestAccessToken();
        } catch (err) {
            setLoading(false);
            toast({
                title: "Google SDK Error",
                description: err.message || "Unable to launch Google Sign-In.",
                variant: "destructive",
            });
        }
    };

    return (
        <div className="space-y-3">
            <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-white/10" />
                <span className="shrink mx-3 text-[10px] font-inter font-bold uppercase tracking-widest text-gray-500">
                    Or continue with
                </span>
                <div className="flex-grow border-t border-white/10" />
            </div>

            <button
                type="button"
                onClick={handleGoogleClick}
                disabled={loading}
                className="w-full h-10 px-4 bg-[#050505] hover:bg-white/[0.06] border border-white/10 hover:border-white/25 rounded-[10px] flex items-center justify-center gap-2.5 text-[13px] font-inter font-semibold text-white transition-all cursor-pointer disabled:opacity-50"
            >
                {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.2-1.5 3.6-5.4 3.6-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z" />
                    </svg>
                )}
                <span>Continue with Google</span>
            </button>
        </div>
    );
}
