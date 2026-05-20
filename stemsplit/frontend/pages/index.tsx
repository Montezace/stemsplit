"use client";
// app/page.tsx (or pages/index.tsx)

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Scissors, Github, Zap } from "lucide-react";
import { uploadAudio, connectProgressSocket, getJob } from "@/lib/api";
import type { Job } from "@/lib/api";
import UploadZone from "@/components/UploadZone";
import ProcessingView from "@/components/ProcessingView";
import ResultsView from "@/components/ResultsView";

type Phase = "idle" | "uploading" | "processing" | "complete" | "failed";

export default function Home() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [job, setJob] = useState<Job | null>(null);
  const [uploadPct, setUploadPct] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const wsCleanupRef = useRef<(() => void) | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Cleanup on unmount
  useEffect(() => () => {
    wsCleanupRef.current?.();
    if (pollRef.current) clearInterval(pollRef.current);
  }, []);

  const startProcessing = async (file: File) => {
    setError(null);
    setPhase("uploading");
    setUploadPct(0);

    try {
      const { job_id, metadata } = await uploadAudio(file, 2, setUploadPct);

      // Seed a minimal job object immediately
      setJob({
        id: job_id,
        filename: file.name,
        status: "queued",
        progress: 0,
        message: "Queued…",
        metadata,
        stems: {},
        error: null,
        created_at: Date.now() / 1000,
        stems_requested: 2,
      });
      setPhase("processing");

      // WebSocket for live progress
      wsCleanupRef.current = connectProgressSocket(job_id, (progress, status, message) => {
        setJob(prev => prev ? { ...prev, progress, status, message } : prev);
        if (status === "complete") {
          wsCleanupRef.current?.();
          // Fetch full job to get stems map
          getJob(job_id).then(fullJob => {
            setJob(fullJob);
            setPhase("complete");
          });
        } else if (status === "failed") {
          wsCleanupRef.current?.();
          setError(message || "Separation failed");
          setPhase("failed");
        }
      });

      // Polling fallback (every 3s) in case WS doesn't connect
      pollRef.current = setInterval(async () => {
        try {
          const updated = await getJob(job_id);
          setJob(updated);
          if (updated.status === "complete") {
            clearInterval(pollRef.current!);
            setPhase("complete");
          } else if (updated.status === "failed") {
            clearInterval(pollRef.current!);
            setError(updated.error || "Failed");
            setPhase("failed");
          }
        } catch { /* network blip — ignore */ }
      }, 3000);

    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Upload failed";
      setError(msg);
      setPhase("failed");
    }
  };

  const reset = () => {
    wsCleanupRef.current?.();
    if (pollRef.current) clearInterval(pollRef.current);
    setPhase("idle");
    setJob(null);
    setError(null);
    setUploadPct(0);
  };

  return (
    <div className="min-h-screen bg-void flex flex-col relative overflow-hidden">

      {/* Background: subtle grid + gradient blobs */}
      <div className="fixed inset-0 pointer-events-none z-0">
        {/* Grid */}
        <div
          className="absolute inset-0 opacity-[0.025]"
          style={{
            backgroundImage: "linear-gradient(#7c6af7 1px, transparent 1px), linear-gradient(90deg, #7c6af7 1px, transparent 1px)",
            backgroundSize: "60px 60px",
          }}
        />
        {/* Blobs */}
        <div className="absolute top-[-20%] left-[-10%] w-[600px] h-[600px] rounded-full bg-accent/8 blur-[120px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[500px] h-[500px] rounded-full bg-teal/6 blur-[100px]" />
      </div>

      {/* Header */}
      <header className="relative z-10 border-b border-border/40">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-accent/20 flex items-center justify-center">
              <Scissors className="w-4 h-4 text-accent-glow" />
            </div>
            <span className="font-display font-bold text-text-bright text-lg tracking-tight">
              Stem<span className="text-accent-glow">Split</span>
            </span>
          </div>

          <div className="flex items-center gap-4">
            <span className="hidden sm:flex items-center gap-1.5 text-xs text-text-dim border border-border rounded-full px-3 py-1.5">
              <Zap className="w-3 h-3 text-accent" />
              Powered by Demucs
            </span>
            <a
              href="https://github.com/facebookresearch/demucs"
              target="_blank"
              rel="noopener noreferrer"
              className="text-text-dim hover:text-text-bright transition-colors"
            >
              <Github className="w-4 h-4" />
            </a>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 py-12">
        <div className="w-full max-w-2xl">

          {/* Hero text — only when idle */}
          <AnimatePresence>
            {phase === "idle" && (
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.4 }}
                className="text-center mb-10"
              >
                <h1 className="font-display text-5xl md:text-6xl font-bold text-white mb-4 leading-none tracking-tight">
                  Split any song<br />
                  <span className="grad-text">into its stems</span>
                </h1>
                <p className="text-text-dim text-lg max-w-md mx-auto leading-relaxed">
                  AI-powered separation of vocals, instrumentals, drums & bass — in seconds.
                </p>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Phase views */}
          <AnimatePresence mode="wait">
            {phase === "idle" && (
              <motion.div key="upload" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <UploadZone onFile={startProcessing} />
              </motion.div>
            )}

            {(phase === "uploading" || phase === "processing") && job && (
              <motion.div key="processing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <ProcessingView job={job} uploadProgress={phase === "uploading" ? uploadPct : undefined} />
              </motion.div>
            )}

            {phase === "uploading" && !job && (
              <motion.div
                key="uploading-pre"
                initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className="glass-bright rounded-2xl p-10 text-center"
              >
                <div className="w-12 h-12 rounded-full border-2 border-accent border-t-transparent animate-spin mx-auto mb-4" />
                <p className="text-text-dim font-mono text-sm">Uploading… {uploadPct}%</p>
              </motion.div>
            )}

            {phase === "complete" && job && (
              <motion.div key="complete" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <ResultsView job={job} onReset={reset} />
              </motion.div>
            )}

            {phase === "failed" && (
              <motion.div
                key="failed"
                initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className="glass-bright rounded-2xl p-10 text-center border border-rose/20"
              >
                <div className="text-4xl mb-4">⚠</div>
                <h3 className="font-display font-semibold text-text-bright mb-2">Processing failed</h3>
                <p className="text-rose text-sm mb-6 font-mono">{error || "Unknown error"}</p>
                <button
                  onClick={reset}
                  className="px-6 py-2.5 rounded-full bg-rose/10 hover:bg-rose/20 border border-rose/30 text-rose text-sm font-medium transition-all"
                >
                  Try again
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-border/30 py-5">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-text-dim/50 text-xs font-mono">
            StemSplit — open source audio separation
          </p>
          <p className="text-text-dim/40 text-xs font-mono">
            Uses <a href="https://github.com/facebookresearch/demucs" className="hover:text-text-dim transition-colors underline" target="_blank" rel="noopener">Demucs</a> by Meta AI Research
          </p>
        </div>
      </footer>
    </div>
  );
}
