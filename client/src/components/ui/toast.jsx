"use client";

import React, { createContext, useContext, useState } from "react";

const ToastContext = createContext(null);

let toastIdCounter = 0;

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const toast = React.useCallback((argsOrTitle, options = {}) => {
    const id = options.id || (typeof argsOrTitle === 'object' && argsOrTitle.id) || (++toastIdCounter);

    let title = argsOrTitle;
    let description = options.description;
    let action = options.action;
    let duration = options.duration;
    let type = options.type;

    // Handle Shadcn-style object argument: toast({ title, description, variant })
    if (typeof argsOrTitle === 'object' && argsOrTitle !== null) {
      title = argsOrTitle.title;
      description = argsOrTitle.description;
      action = argsOrTitle.action;
      duration = argsOrTitle.duration;
      // Map 'destructive' variant to 'error' type
      if (argsOrTitle.variant === 'destructive') {
        type = 'error';
      } else if (argsOrTitle.type) {
        type = argsOrTitle.type;
      }
    }

    setToasts([{ id, title, description, action, duration: duration ?? 4000, type }]);

    const timer = setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration ?? 4000);

    return { id, dismiss: () => clearTimeout(timer) };
  }, []);

  toast.loading = (message, options = {}) => toast(message, { ...options, type: "loading" });
  toast.error = (message, options = {}) => toast(message, { ...options, type: "error" });
  toast.success = (message, options = {}) => toast(message, { ...options, type: "success" });

  return (
    <ToastContext.Provider value={{
      toast,
      loading: toast.loading,
      error: toast.error,
      success: toast.success
    }}>
      {children}

      {/* ✅ FLEX CONTAINER (Sonner style) */}
      <ol
        className="
          fixed top-6 left-1/2 -translate-x-1/2
          z-[9999]
          flex flex-col items-center
          gap-3
          pointer-events-none
        "
      >
        {toasts.map((t, index) => (
          <li
            key={t.id}
            tabIndex={0}
            className={`text-center
              cn-toast
              pointer-events-auto
              w-[380px] max-w-[calc(100vw-2rem)]
              rounded-[16px] border backdrop-blur-xl shadow-2xl
              px-5 py-3.5
              flex flex-col gap-1
              animate-toast-in
              bg-[#0a0a0a]/95 text-white
              ${t.type === 'error' ? 'border-red-500/40 shadow-[0_0_25px_rgba(239,68,68,0.15)]' :
                t.type === 'success' ? 'border-emerald-500/40 shadow-[0_0_25px_rgba(16,185,129,0.15)]' :
                  t.type === 'loading' ? 'border-white/25' :
                    'border-white/15'}`}
            style={{
              "--index": index,
            }}
          >
            <p className={`font-urbanist font-bold text-[15px] tracking-tight ${
              t.type === 'error' ? 'text-red-400' :
                t.type === 'success' ? 'text-emerald-400' :
                  'text-white'
            }`}>
              {t.title}
            </p>

            {t.description && (
              <p className="font-inter text-[13px] text-gray-300 leading-relaxed">
                {t.description}
              </p>
            )}

            {t.action && (
              <button
                onClick={() => {
                  t.action.onClick();
                  setToasts((prev) =>
                    prev.filter((x) => x.id !== t.id)
                  );
                }}
                className="self-end mt-2 text-sm font-medium text-blue-600 hover:underline"
              >
                {t.action.label}
              </button>
            )}
          </li>
        ))}
      </ol>
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}
