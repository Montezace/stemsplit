"use client";
// components/ResultsView.tsx

import React from "react";
import { motion } from "framer-motion";
import { CheckCircle, RotateCcw, Clock, Music } from "lucide-react";
import type { Job } from "@/lib/api";
import { formatDuration, formatFileSize } from "@/lib/api";
import StemPlayer from "./StemPlayer";

interface Props {
  job: Job;
  onReset: () => void;
}

export default function ResultsView({ job, onReset }: Props) {
  const stems = Object.keys(job.stems);
  const meta = job.metadata;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="w-full space-y-6"
    >
      {/* Success banner */}
      <div className="glass-bright rounded-2xl p-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-teal/10 flex items-center justify-center">
            <CheckCircle className="w-5 h-5 text-teal" />
          </div>
          <div>
            <h3 className="font-display font-semibold text-text-bright text-sm">Separation complete</h3>
            <p className="text-text-dim text-xs font-mono truncate max-w-[200px] sm:max-w-xs">
              {job.filename}
            </p>
          </div>
        </div>

        {/* Metadata pills */}
        <div className="hidden sm:flex items-center gap-2 text-xs text-text-dim font-mono">
          {meta?.duration > 0 && (
            <span className="flex items-center gap-1 bg-surface-2 px-2.5 py-1 rounded-full border border-border">
              <Clock className="w-3 h-3" />
              {formatDuration(meta.duration)}
            </span>
          )}
          {meta?.size_bytes > 0 && (
            <span className="flex items-center gap-1 bg-surface-2 px-2.5 py-1 rounded-full border border-border">
              <Music className="w-3 h-3" />
              {formatFileSize(meta.size_bytes)}
            </span>
          )}
        </div>
      </div>

      {/* Stems grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {stems.map((stemName, i) => (
          <StemPlayer
            key={stemName}
            jobId={job.id}
            stemName={stemName}
            filename={job.filename || "track"}
            index={i}
          />
        ))}
      </div>

      {/* Start over */}
      <div className="flex justify-center pt-2">
        <motion.button
          whileTap={{ scale: 0.96 }}
          onClick={onReset}
          className="flex items-center gap-2 px-5 py-2.5 rounded-full text-sm text-text-dim hover:text-text-bright border border-border hover:border-border-bright transition-all"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Split another track
        </motion.button>
      </div>
    </motion.div>
  );
}
