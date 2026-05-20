"use client";
// components/UploadZone.tsx

import React, { useCallback, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Upload, Music, Zap } from "lucide-react";
import clsx from "clsx";

const ALLOWED_TYPES = ["audio/mpeg", "audio/wav", "audio/flac", "audio/x-flac", "audio/aac", "audio/m4a", "audio/mp4", "audio/ogg", "audio/x-m4a"];
const ALLOWED_EXTS = [".mp3", ".wav", ".flac", ".m4a", ".aac", ".ogg"];
const MAX_MB = 100;

interface Props {
  onFile: (file: File) => void;
  disabled?: boolean;
}

export default function UploadZone({ onFile, disabled }: Props) {
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const validate = (file: File): string | null => {
    const ext = "." + file.name.split(".").pop()?.toLowerCase();
    const typeOk = ALLOWED_TYPES.some(t => file.type.startsWith(t.split("/")[0]) && file.type.includes(t.split("/")[1]));
    const extOk = ALLOWED_EXTS.includes(ext);
    if (!typeOk && !extOk) return `Unsupported format. Use: ${ALLOWED_EXTS.join(", ")}`;
    if (file.size > MAX_MB * 1024 * 1024) return `File too large. Max ${MAX_MB} MB.`;
    return null;
  };

  const handleFile = useCallback((file: File) => {
    const err = validate(file);
    if (err) { setError(err); return; }
    setError(null);
    onFile(file);
  }, [onFile]);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  }, [handleFile]);

  const onDragOver = (e: React.DragEvent) => { e.preventDefault(); setDragActive(true); };
  const onDragLeave = () => setDragActive(false);
  const onInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
  };

  return (
    <div className="w-full">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className={clsx(
          "relative group cursor-pointer rounded-2xl border-2 border-dashed transition-all duration-300",
          "flex flex-col items-center justify-center text-center",
          "min-h-[320px] md:min-h-[400px] px-8 py-12",
          dragActive
            ? "border-accent bg-accent/5 shadow-glow drop-active"
            : "border-border hover:border-border-bright hover:bg-surface/40",
          disabled && "pointer-events-none opacity-50"
        )}
        onDrop={onDrop}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onClick={() => !disabled && inputRef.current?.click()}
      >
        {/* Background glow blob */}
        <div className="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none">
          <div className={clsx(
            "absolute inset-[-50%] rounded-full blur-3xl transition-opacity duration-500",
            "bg-gradient-radial from-accent/10 via-transparent to-transparent",
            dragActive ? "opacity-100" : "opacity-0 group-hover:opacity-60"
          )} />
        </div>

        <input
          ref={inputRef}
          type="file"
          accept={ALLOWED_EXTS.join(",")}
          onChange={onInputChange}
          className="hidden"
        />

        {/* Icon */}
        <motion.div
          animate={dragActive ? { scale: 1.15, rotate: 5 } : { scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 300, damping: 20 }}
          className="relative mb-6"
        >
          <div className={clsx(
            "w-20 h-20 rounded-2xl flex items-center justify-center transition-all duration-300",
            dragActive
              ? "bg-accent/20 shadow-glow"
              : "bg-surface-2 group-hover:bg-accent/10"
          )}>
            <AnimatePresence mode="wait">
              {dragActive ? (
                <motion.div key="drop" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                  <Zap className="w-9 h-9 text-accent-glow" />
                </motion.div>
              ) : (
                <motion.div key="up" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}>
                  <Music className="w-9 h-9 text-text-mid group-hover:text-accent-glow transition-colors" />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          {/* pulse rings */}
          {dragActive && (
            <>
              <motion.div
                className="absolute inset-0 rounded-2xl border border-accent/40"
                animate={{ scale: [1, 1.6], opacity: [0.6, 0] }}
                transition={{ duration: 1.2, repeat: Infinity }}
              />
              <motion.div
                className="absolute inset-0 rounded-2xl border border-accent/20"
                animate={{ scale: [1, 2], opacity: [0.4, 0] }}
                transition={{ duration: 1.2, repeat: Infinity, delay: 0.3 }}
              />
            </>
          )}
        </motion.div>

        {/* Text */}
        <h3 className="font-display text-xl font-semibold text-text-bright mb-2">
          {dragActive ? "Drop to split" : "Drop your track here"}
        </h3>
        <p className="text-text-dim text-sm mb-6 max-w-xs leading-relaxed">
          Drag & drop or{" "}
          <span className="text-accent-glow font-medium underline underline-offset-2">browse files</span>
          . Up to 100 MB.
        </p>

        {/* Format badges */}
        <div className="flex flex-wrap gap-2 justify-center">
          {["MP3", "WAV", "FLAC", "M4A", "AAC"].map(fmt => (
            <span
              key={fmt}
              className="px-2.5 py-1 rounded-md text-xs font-mono font-medium bg-surface-2 text-text-dim border border-border"
            >
              {fmt}
            </span>
          ))}
        </div>
      </motion.div>

      {/* Error */}
      <AnimatePresence>
        {error && (
          <motion.p
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="mt-3 text-rose text-sm text-center font-medium"
          >
            ⚠ {error}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
