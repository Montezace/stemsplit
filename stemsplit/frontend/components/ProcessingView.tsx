"use client";
// components/ProcessingView.tsx

import React from "react";
import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import type { Job } from "@/lib/api";

const STAGES = [
  { key: "queued",        label: "Queued",        pct: 0  },
  { key: "preprocessing", label: "Preprocessing",  pct: 15 },
  { key: "processing",    label: "Separating stems", pct: 50 },
  { key: "finalising",    label: "Finalising",     pct: 90 },
  { key: "complete",      label: "Complete",       pct: 100 },
];

interface Props {
  job: Job;
  uploadProgress?: number;
}

export default function ProcessingView({ job, uploadProgress }: Props) {
  const displayProgress = job.status === "queued" && uploadProgress !== undefined && uploadProgress < 100
    ? Math.min(uploadProgress * 0.12, 12) // upload phase: 0→12%
    : job.progress;

  const stageIndex = STAGES.findIndex(s => s.key === job.status);
  const stageLabel = STAGES[stageIndex]?.label ?? "Processing";

  const statusColor: Record<string, string> = {
    queued: "#6b6b9a",
    preprocessing: "#ffa94d",
    processing: "#7c6af7",
    finalising: "#00e5c8",
    complete: "#00e5c8",
    failed: "#ff4d6d",
  };
  const color = statusColor[job.status] ?? "#7c6af7";

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="w-full glass-bright rounded-2xl p-8 md:p-12"
    >
      {/* Animated icon */}
      <div className="flex justify-center mb-8">
        <div className="relative">
          {/* Orbit ring */}
          <motion.div
            className="absolute inset-[-16px] rounded-full border border-accent/20"
            animate={{ rotate: 360 }}
            transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
          >
            <div
              className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full"
              style={{ background: color, boxShadow: `0 0 8px ${color}` }}
            />
          </motion.div>

          {/* Center orb */}
          <div
            className="w-16 h-16 rounded-full flex items-center justify-center"
            style={{ background: `${color}20`, boxShadow: `0 0 30px ${color}40` }}
          >
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
            >
              <Loader2 className="w-8 h-8" style={{ color }} />
            </motion.div>
          </div>
        </div>
      </div>

      {/* Stage label */}
      <div className="text-center mb-2">
        <span className="font-display text-2xl font-semibold text-text-bright">{stageLabel}</span>
      </div>

      {/* Message */}
      {job.message && (
        <p className="text-center text-text-dim text-sm mb-6 font-mono truncate max-w-xs mx-auto">
          {job.message}
        </p>
      )}

      {/* Progress bar */}
      <div className="mb-8">
        <div className="flex justify-between text-xs text-text-dim font-mono mb-2">
          <span>{stageLabel}</span>
          <span>{Math.round(displayProgress)}%</span>
        </div>
        <div className="h-1.5 bg-surface rounded-full overflow-hidden">
          <motion.div
            className="h-full rounded-full relative"
            initial={{ width: "0%" }}
            animate={{ width: `${displayProgress}%` }}
            transition={{ duration: 0.6, ease: "easeOut" }}
            style={{ background: `linear-gradient(90deg, ${color}, ${color}cc)` }}
          >
            {/* Shimmer */}
            <motion.div
              className="absolute inset-0 opacity-60"
              style={{
                background: `linear-gradient(90deg, transparent 0%, white 50%, transparent 100%)`,
                backgroundSize: "200% 100%",
              }}
              animate={{ backgroundPosition: ["-200% 0", "200% 0"] }}
              transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
            />
          </motion.div>
        </div>
      </div>

      {/* Stage pipeline */}
      <div className="flex items-center justify-between gap-1">
        {STAGES.filter(s => s.key !== "queued").map((stage, i) => {
          const isComplete = STAGES.findIndex(s => s.key === job.status) > i;
          const isActive = stage.key === job.status;
          return (
            <React.Fragment key={stage.key}>
              <div className="flex flex-col items-center gap-1.5 flex-1">
                <div
                  className="w-2 h-2 rounded-full transition-all duration-500"
                  style={{
                    background: isComplete || isActive ? color : "#1e1e35",
                    boxShadow: isActive ? `0 0 8px ${color}` : "none",
                    transform: isActive ? "scale(1.4)" : "scale(1)",
                  }}
                />
                <span className="text-[9px] font-mono text-text-dim text-center leading-tight hidden sm:block">
                  {stage.label}
                </span>
              </div>
              {i < STAGES.length - 2 && (
                <div
                  className="h-px flex-1 transition-all duration-700"
                  style={{ background: isComplete ? `${color}60` : "#1e1e35" }}
                />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {/* File info */}
      {job.filename && (
        <p className="text-center text-text-dim/50 text-xs font-mono mt-6 truncate">
          {job.filename}
        </p>
      )}
    </motion.div>
  );
}
