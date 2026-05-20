// lib/api.ts  — StemSplit API client

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface AudioMetadata {
  duration: number;
  size_bytes: number;
  bitrate: number;
  format: string;
  sample_rate: number;
  channels: number;
  codec: string;
  error?: string;
}

export interface Job {
  id: string;
  filename: string;
  status: "queued" | "preprocessing" | "processing" | "finalising" | "complete" | "failed";
  progress: number;
  message: string;
  metadata: AudioMetadata;
  stems: Record<string, string>;
  error: string | null;
  created_at: number;
  stems_requested: number;
}

export interface UploadResponse {
  job_id: string;
  metadata: AudioMetadata;
}

// ── Upload ────────────────────────────────────────────────────────────────────

export async function uploadAudio(
  file: File,
  stems: 2 | 4 = 2,
  onProgress?: (pct: number) => void
): Promise<UploadResponse> {
  const formData = new FormData();
  formData.append("file", file);

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    xhr.upload.addEventListener("progress", (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    });

    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(JSON.parse(xhr.responseText));
      } else {
        const err = tryParseError(xhr.responseText);
        reject(new Error(err));
      }
    });

    xhr.addEventListener("error", () => reject(new Error("Network error during upload")));
    xhr.addEventListener("abort", () => reject(new Error("Upload aborted")));

    xhr.open("POST", `${API_URL}/api/upload?stems=${stems}`);
    xhr.send(formData);
  });
}

// ── Job polling ───────────────────────────────────────────────────────────────

export async function getJob(jobId: string): Promise<Job> {
  const res = await fetch(`${API_URL}/api/jobs/${jobId}`);
  if (!res.ok) throw new Error(`Job not found (${res.status})`);
  return res.json();
}

export async function deleteJob(jobId: string): Promise<void> {
  await fetch(`${API_URL}/api/jobs/${jobId}`, { method: "DELETE" });
}

// ── Stem URLs ─────────────────────────────────────────────────────────────────

export function getStreamUrl(jobId: string, stemName: string): string {
  return `${API_URL}/api/jobs/${jobId}/stream/${stemName}`;
}

export function getDownloadUrl(jobId: string, stemName: string): string {
  return `${API_URL}/api/jobs/${jobId}/download/${stemName}`;
}

// ── WebSocket progress ────────────────────────────────────────────────────────

export type ProgressCallback = (progress: number, status: Job["status"], message: string) => void;

export function connectProgressSocket(jobId: string, onMessage: ProgressCallback): () => void {
  const wsUrl = API_URL.replace(/^http/, "ws");
  const ws = new WebSocket(`${wsUrl}/ws/${jobId}`);

  ws.onmessage = (e) => {
    try {
      const data = JSON.parse(e.data);
      onMessage(data.progress ?? 0, data.status ?? "queued", data.message ?? "");
    } catch { /* ignore */ }
  };

  ws.onerror = (e) => console.warn("WS error:", e);

  return () => ws.close();
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function tryParseError(text: string): string {
  try {
    const data = JSON.parse(text);
    return data.detail || data.message || text;
  } catch {
    return text || "Unknown error";
  }
}

export function formatDuration(seconds: number): string {
  if (!seconds) return "–";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function formatFileSize(bytes: number): string {
  if (!bytes) return "–";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const STEM_META: Record<string, { label: string; color: string; glow: string; icon: string }> = {
  vocals: {
    label: "Vocals",
    color: "#9b8bff",
    glow: "rgba(155,139,255,0.25)",
    icon: "🎤",
  },
  instrumental: {
    label: "Instrumental",
    color: "#00e5c8",
    glow: "rgba(0,229,200,0.2)",
    icon: "🎸",
  },
  drums: {
    label: "Drums",
    color: "#ffa94d",
    glow: "rgba(255,169,77,0.2)",
    icon: "🥁",
  },
  bass: {
    label: "Bass",
    color: "#ff4d6d",
    glow: "rgba(255,77,109,0.2)",
    icon: "🎵",
  },
  other: {
    label: "Other",
    color: "#74c0fc",
    glow: "rgba(116,192,252,0.2)",
    icon: "🎹",
  },
};
