"use client";
// components/StemPlayer.tsx

import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Play, Pause, Download } from "lucide-react";
import { getStreamUrl, getDownloadUrl, STEM_META } from "@/lib/api";
import clsx from "clsx";

interface Props {
  jobId: string;
  stemName: string;
  filename: string;
  index: number;
}

export default function StemPlayer({ jobId, stemName, filename, index }: Props) {
  const meta = STEM_META[stemName] ?? { label: stemName, color: "#7c6af7", glow: "rgba(124,106,247,0.2)", icon: "🎵" };
  const streamUrl = getStreamUrl(jobId, stemName);
  const downloadUrl = getDownloadUrl(jobId, stemName);

  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [loading, setLoading] = useState(false);
  const progressRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
      setProgress(audio.duration ? (audio.currentTime / audio.duration) * 100 : 0);
    };
    const onLoadedMetadata = () => setDuration(audio.duration);
    const onEnded = () => { setPlaying(false); setProgress(0); setCurrentTime(0); };
    const onWaiting = () => setLoading(true);
    const onCanPlay = () => setLoading(false);

    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("canplay", onCanPlay);

    return () => {
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("canplay", onCanPlay);
    };
  }, []);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      if (!audio.src) audio.src = streamUrl;
      await audio.play();
      setPlaying(true);
    }
  };

  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    const bar = progressRef.current;
    if (!audio || !bar) return;
    const rect = bar.getBoundingClientRect();
    const pct = (e.clientX - rect.left) / rect.width;
    audio.currentTime = pct * audio.duration;
  };

  const fmt = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.12, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="glass-bright rounded-2xl overflow-hidden"
      style={{ boxShadow: `0 0 40px ${meta.glow}` }}
    >
      <audio ref={audioRef} preload="none" />

      {/* Top accent line */}
      <div className="h-px" style={{ background: `linear-gradient(90deg, transparent, ${meta.color}60, transparent)` }} />

      <div className="p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-lg"
              style={{ background: `${meta.color}18` }}
            >
              {meta.icon}
            </div>
            <div>
              <h3 className="font-display font-semibold text-text-bright">{meta.label}</h3>
              <p className="text-xs text-text-dim font-mono">{filename.replace(/\.[^.]+$/, "")}</p>
            </div>
          </div>

          {/* Waveform animation when playing */}
          <div className={clsx("flex items-end gap-[3px] h-6", !playing && "opacity-0")}>
            {[...Array(8)].map((_, i) => (
              <div
                key={i}
                className="waveform-bar"
                style={{
                  color: meta.color,
                  height: `${Math.random() * 60 + 40}%`,
                  animationDelay: `${i * 0.1}s`,
                }}
              />
            ))}
          </div>
        </div>

        {/* Progress bar */}
        <div
          ref={progressRef}
          className="h-1 bg-surface rounded-full mb-3 cursor-pointer group relative"
          onClick={seek}
        >
          <div
            className="h-full rounded-full transition-all duration-100"
            style={{ width: `${progress}%`, background: meta.color }}
          >
            <div
              className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
              style={{ background: meta.color, boxShadow: `0 0 8px ${meta.color}` }}
            />
          </div>
        </div>

        <div className="flex justify-between text-xs font-mono text-text-dim mb-4">
          <span>{fmt(currentTime)}</span>
          <span>{fmt(duration)}</span>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-3">
          {/* Play/Pause */}
          <motion.button
            whileTap={{ scale: 0.92 }}
            onClick={togglePlay}
            className={clsx(
              "w-11 h-11 rounded-full flex items-center justify-center transition-all",
              "border border-border hover:border-transparent",
              playing ? "text-void" : "text-text-bright hover:text-void"
            )}
            style={playing ? { background: meta.color, boxShadow: `0 0 20px ${meta.glow}` } : {}}
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
            ) : playing ? (
              <Pause className="w-4 h-4" />
            ) : (
              <Play className="w-4 h-4 ml-0.5" />
            )}
          </motion.button>

          {/* Download */}
          <motion.a
            whileTap={{ scale: 0.95 }}
            href={downloadUrl}
            download
            className={clsx(
              "flex-1 flex items-center justify-center gap-2 h-11 rounded-full",
              "text-sm font-medium transition-all",
              "border border-border hover:border-current",
            )}
            style={{ color: meta.color }}
          >
            <Download className="w-4 h-4" />
            Download {meta.label}
          </motion.a>
        </div>
      </div>
    </motion.div>
  );
}
