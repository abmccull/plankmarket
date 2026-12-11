"use client";

import { useState, useSyncExternalStore } from "react";
import { Info, X } from "lucide-react";

interface OnboardingTipProps {
  id: string;
  children: React.ReactNode;
}

function getStorageKey(id: string) {
  return `onboarding-tip-${id}`;
}

const noopSubscribe = () => () => {};

export function OnboardingTip({ id, children }: OnboardingTipProps) {
  const [dismissedInSession, setDismissedInSession] = useState(false);
  const isDismissedInStorage = useSyncExternalStore(
    noopSubscribe,
    () => {
      try {
        return window.localStorage.getItem(getStorageKey(id)) === "true";
      } catch {
        return false;
      }
    },
    () => true,
  );

  if (dismissedInSession || isDismissedInStorage) return null;

  const handleDismiss = () => {
    try {
      window.localStorage.setItem(getStorageKey(id), "true");
    } catch {
      // Ignore storage quota / privacy mode errors
    }
    setDismissedInSession(true);
  };

  return (
    <div className="rounded-lg border border-info/30 bg-info/10 dark:bg-info/10 dark:border-info/30 px-4 py-3 mb-4">
      <div className="flex items-start gap-3">
        <Info className="h-4 w-4 text-info dark:text-info mt-0.5 flex-shrink-0" aria-hidden="true" />
        <div className="flex-1 text-sm text-blue-800 dark:text-blue-200">
          {children}
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          className="text-info dark:text-info hover:text-info dark:hover:text-info-foreground flex-shrink-0"
          aria-label="Dismiss tip"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
