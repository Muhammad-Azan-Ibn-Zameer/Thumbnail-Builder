"use client"
import { useEffect , useState } from "react";

export function useFauxProgress(isLoading: boolean, startedAt: number, expectedDurationMs = 8000) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!isLoading) {
      setProgress(100); // real completion always overrides and snaps to 100
      return;
    }

    //? #? Compute progress immediately on mount/update so elapsed startedAt never flashes 0% before the first tick.
    const updateProgress = () => {
      const elapsed = Math.max(0, Date.now() - startedAt);
      const ceiling = 99;
      const pct = ceiling * (1 - Math.exp(-elapsed / expectedDurationMs));
      setProgress(Math.min(pct, ceiling));
    };

    updateProgress();
    const interval = setInterval(updateProgress, 100);

    return () => clearInterval(interval);

  }, [isLoading, startedAt, expectedDurationMs]);

  return progress;
}
