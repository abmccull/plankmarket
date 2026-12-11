import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface BulkListingItem {
  id: string;
  title: string;
  materialType: string;
  totalSqFt: number;
  askPricePerSqFt: number;
  hasPhotos: boolean;
  mediaCount: number;
}

interface BulkUploadState {
  sellerId: string | null;
  batchId: string | null;
  listings: BulkListingItem[];
  currentPhotoIndex: number;
  hasHydrated: boolean;
  bindSeller: (sellerId: string) => void;
  setBatch: (batchId: string, listings: BulkListingItem[], sellerId?: string | null) => void;
  markListingHasPhotos: (listingId: string, mediaCount: number) => void;
  setCurrentPhotoIndex: (index: number) => void;
  setHasHydrated: (hydrated: boolean) => void;
  reset: () => void;
}

export const useBulkUploadStore = create<BulkUploadState>()(
  persist(
    (set) => ({
      sellerId: null,
      batchId: null,
      listings: [],
      currentPhotoIndex: 0,
      hasHydrated: false,

      bindSeller: (sellerId) =>
        set((state) => {
          if (state.sellerId && state.sellerId !== sellerId) {
            return {
              sellerId,
              batchId: null,
              listings: [],
              currentPhotoIndex: 0,
            };
          }
          return { sellerId };
        }),

      setBatch: (batchId, listings, sellerId) =>
        set((state) => ({
          sellerId: sellerId !== undefined ? sellerId : state.sellerId,
          batchId,
          listings,
          currentPhotoIndex: 0,
        })),

      markListingHasPhotos: (listingId, mediaCount) =>
        set((state) => ({
          listings: state.listings.map((l) =>
            l.id === listingId
              ? { ...l, hasPhotos: mediaCount > 0, mediaCount }
              : l
          ),
        })),

      setCurrentPhotoIndex: (index) => set({ currentPhotoIndex: index }),

      setHasHydrated: (hydrated) => set({ hasHydrated: hydrated }),

      reset: () =>
        set({
          batchId: null,
          listings: [],
          currentPhotoIndex: 0,
        }),
    }),
    {
      name: "plankmarket-bulk-upload",
      storage: {
        getItem: (name) => {
          if (typeof window === "undefined") return null;
          try {
            const str = window.sessionStorage.getItem(name);
            return str ? JSON.parse(str) : null;
          } catch {
            return null;
          }
        },
        setItem: (name, value) => {
          if (typeof window === "undefined") return;
          try {
            window.sessionStorage.setItem(name, JSON.stringify(value));
          } catch {
            // Ignore storage quota or private-mode errors
          }
        },
        removeItem: (name) => {
          if (typeof window === "undefined") return;
          try {
            window.sessionStorage.removeItem(name);
          } catch {
            // Ignore storage errors
          }
        },
      },
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
      partialize: (state) =>
        ({
          sellerId: state.sellerId,
          batchId: state.batchId,
          listings: state.listings,
          currentPhotoIndex: state.currentPhotoIndex,
        }) as unknown as BulkUploadState,
    }
  )
);
