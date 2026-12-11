"use client";

import { useState, useSyncExternalStore } from "react";
import { AlertTriangle, X } from "lucide-react";

const DISMISSED_KEY = "verification-pending-banner-dismissed";
const emptySubscribe = () => () => {};

function getStoredDismissed() {
  try {
    return window.sessionStorage.getItem(DISMISSED_KEY) === "true";
  } catch {
    return false;
  }
}

export function VerificationPendingBanner() {
  const storedDismissed = useSyncExternalStore(
    emptySubscribe,
    getStoredDismissed,
    () => false,
  );
  const [dismissedOverride, setDismissedOverride] = useState(false);

  if (storedDismissed || dismissedOverride) return null;

  const handleDismiss = () => {
    try {
      window.sessionStorage.setItem(DISMISSED_KEY, "true");
    } catch {
      // Ignore storage access errors
    }
    setDismissedOverride(true);
  };

  return (
    <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-900 dark:bg-amber-950/20">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <AlertTriangle
            className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-500"
            aria-hidden="true"
          />
          <p className="text-sm text-amber-800 dark:text-amber-200">
            Verification pending — set up your account while we review your
            application.
          </p>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          className="shrink-0 text-amber-600 hover:text-amber-800 dark:text-amber-400 dark:hover:text-amber-200"
          aria-label="Dismiss banner"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
