import styles from "./thumbnail-skeleton.module.css";
import { Loader2 } from "lucide-react";
import { useFauxProgress } from "@/hooks/use-faux-progress";

export function ThumbnailSkeleton({
  isloading,
  startedAt,
  duration = 45000,
}: {
  isloading: boolean;
  startedAt: number;
  duration?: number;
}) {
  const progress = useFauxProgress(isloading, startedAt, duration);

  return (
    <div
      className="absolute inset-0 overflow-hidden rounded-[inherit] bg-[#141415]"
      aria-label="Generating image"
      role="img"
    >
      <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1 font-mono text-xs font-medium text-white backdrop-blur-sm">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        {Math.round(progress)}%
      </div>

      {/* Dim dotted background */}
      <div
        className="absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            "radial-gradient(circle at center, #ffffff 1px, transparent 1px)",
          backgroundSize: "16px 16px",
        }}
      />

      {/* Bright morphing dotted mask */}
      <div
        className={`absolute inset-0 ${styles.morphingMask}`}
        style={{
          backgroundImage:
            "radial-gradient(circle at center, #ffffff 1.2px, transparent 1.2px)",
          backgroundSize: "16px 16px",
          WebkitMaskImage:
            "radial-gradient(circle, black 2%, transparent 60%)",
          maskImage: "radial-gradient(circle, black 2%, transparent 60%)",
          WebkitMaskRepeat: "no-repeat",
          maskRepeat: "no-repeat",
        }}
      />
    </div>
  );
}

export default ThumbnailSkeleton;
