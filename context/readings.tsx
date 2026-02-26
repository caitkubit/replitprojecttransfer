import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, ReactNode } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "@bp_readings";

export type Reading = {
  id: string;
  date: string;
  systolic: number;
  diastolic: number;
  pulse: number;
};

export type BPCategory = "normal" | "elevated" | "high1" | "high2" | "crisis";

export function getBPCategory(systolic: number, diastolic: number): BPCategory {
  if (systolic > 180 || diastolic > 120) return "crisis";
  if (systolic >= 140 || diastolic >= 90) return "high2";
  if (systolic >= 130 || diastolic >= 80) return "high1";
  if (systolic >= 120 && diastolic < 80) return "elevated";
  return "normal";
}

export function getCategoryLabel(category: BPCategory): string {
  switch (category) {
    case "normal": return "Normal";
    case "elevated": return "Elevated";
    case "high1": return "High Stage 1";
    case "high2": return "High Stage 2";
    case "crisis": return "Crisis";
  }
}

interface ReadingsContextValue {
  readings: Reading[];
  isLoading: boolean;
  addReading: (reading: Omit<Reading, "id">) => Promise<void>;
  updateReading: (reading: Reading) => Promise<void>;
  deleteReading: (id: string) => Promise<void>;
  getReadingsForRange: (days: number) => Reading[];
}

const ReadingsContext = createContext<ReadingsContextValue | null>(null);

export function ReadingsProvider({ children }: { children: ReactNode }) {
  const [readings, setReadings] = useState<Reading[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (stored) {
          setReadings(JSON.parse(stored));
        }
      } catch (e) {
        console.error("Failed to load readings", e);
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  const persist = useCallback(async (updated: Reading[]) => {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  }, []);

  const addReading = useCallback(async (reading: Omit<Reading, "id">) => {
    const newReading: Reading = {
      ...reading,
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    };
    setReadings((prev) => {
      const updated = [newReading, ...prev].sort((a, b) =>
        new Date(b.date).getTime() - new Date(a.date).getTime()
      );
      persist(updated);
      return updated;
    });
  }, [persist]);

  const updateReading = useCallback(async (reading: Reading) => {
    setReadings((prev) => {
      const updated = prev.map((r) => r.id === reading.id ? reading : r)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      persist(updated);
      return updated;
    });
  }, [persist]);

  const deleteReading = useCallback(async (id: string) => {
    setReadings((prev) => {
      const updated = prev.filter((r) => r.id !== id);
      persist(updated);
      return updated;
    });
  }, [persist]);

  const getReadingsForRange = useCallback((days: number) => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    cutoff.setHours(0, 0, 0, 0);
    return readings
      .filter((r) => new Date(r.date) >= cutoff)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [readings]);

  const value = useMemo(() => ({
    readings,
    isLoading,
    addReading,
    updateReading,
    deleteReading,
    getReadingsForRange,
  }), [readings, isLoading, addReading, updateReading, deleteReading, getReadingsForRange]);

  return (
    <ReadingsContext.Provider value={value}>
      {children}
    </ReadingsContext.Provider>
  );
}

export function useReadings() {
  const ctx = useContext(ReadingsContext);
  if (!ctx) throw new Error("useReadings must be used within ReadingsProvider");
  return ctx;
}
