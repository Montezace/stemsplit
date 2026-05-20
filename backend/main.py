"""
StemSplit Backend - FastAPI + Demucs Audio Separation
"""

import os
import uuid
import asyncio
import shutil
import subprocess
import json
import time
from pathlib import Path
from typing import Optional, Dict, Any
from contextlib import asynccontextmanager

from fastapi import FastAPI, File, UploadFile, HTTPException, BackgroundTasks, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
import aiofiles

# ── Config ──────────────────────────────────────────────────────────────────
UPLOAD_DIR = Path("./tmp/uploads")
OUTPUT_DIR = Path("./tmp/outputs")
MAX_FILE_SIZE_MB = int(os.getenv("MAX_FILE_SIZE_MB", "100"))
MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024
ALLOWED_EXTENSIONS = {".mp3", ".wav", ".flac", ".m4a", ".aac", ".ogg"}
CLEANUP_AFTER_HOURS = int(os.getenv("CLEANUP_AFTER_HOURS", "2"))
SEPARATION_MODEL = os.getenv("SEPARATION_MODEL", "htdemucs")  # htdemucs | htdemucs_ft | mdx_extra

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

# ── In-memory job store (swap for Redis in production) ──────────────────────
jobs: Dict[str, Dict[str, Any]] = {}
websocket_connections: Dict[str, list] = {}


# ── Lifespan ─────────────────────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup: kick off background cleanup
    cleanup_task = asyncio.create_task(periodic_cleanup())
    yield
    cleanup_task.cancel()


app = FastAPI(
    title="StemSplit API",
    description="AI-powered audio stem separation",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Tighten in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Helpers ──────────────────────────────────────────────────────────────────

def get_audio_metadata(file_path: Path) -> Dict[str, Any]:
    """Extract duration + basic metadata via ffprobe."""
    try:
        result = subprocess.run(
            [
                "ffprobe", "-v", "quiet",
                "-print_format", "json",
                "-show_format",
                "-show_streams",
                str(file_path),
            ],
            capture_output=True, text=True, timeout=30,
        )
        data = json.loads(result.stdout)
        fmt = data.get("format", {})
        streams = data.get("streams", [])
        audio_stream = next((s for s in streams if s.get("codec_type") == "audio"), {})
        return {
            "duration": float(fmt.get("duration", 0)),
            "size_bytes": int(fmt.get("size", 0)),
            "bitrate": int(fmt.get("bit_rate", 0)),
            "format": fmt.get("format_name", "unknown"),
            "sample_rate": int(audio_stream.get("sample_rate", 0)),
            "channels": audio_stream.get("channels", 0),
            "codec": audio_stream.get("codec_name", "unknown"),
        }
    except Exception as e:
        return {"duration": 0, "error": str(e)}


def preprocess_audio(input_path: Path, output_path: Path) -> bool:
    """Normalise to 44100 Hz stereo WAV using FFmpeg."""
    try:
        result = subprocess.run(
            [
                "ffmpeg", "-y",
                "-i", str(input_path),
                "-ar", "44100",
                "-ac", "2",
                "-c:a", "pcm_s16le",
                str(output_path),
            ],
            capture_output=True, text=True, timeout=300,
        )
        return result.returncode == 0
    except Exception:
        return False


async def broadcast_progress(job_id: str, progress: int, status: str, message: str = ""):
    """Push progress updates to all WebSocket listeners for a job."""
    jobs[job_id]["progress"] = progress
    jobs[job_id]["status"] = status
    if message:
        jobs[job_id]["message"] = message

    payload = json.dumps({"progress": progress, "status": status, "message": message})
    conns = websocket_connections.get(job_id, [])
    dead = []
    for ws in conns:
        try:
            await ws.send_text(payload)
        except Exception:
            dead.append(ws)
    for ws in dead:
        conns.remove(ws)


async def run_separation(job_id: str, wav_path: Path, output_base: Path, stems: int = 2):
    """Run Demucs in a thread so the event loop stays free."""
    loop = asyncio.get_event_loop()
    await loop.run_in_executor(None, _demucs_sync, job_id, wav_path, output_base, stems)


def _demucs_sync(job_id: str, wav_path: Path, output_base: Path, stems: int):
    """Blocking Demucs call — runs in thread pool."""
    try:
        model = SEPARATION_MODEL

        # Build demucs command
        cmd = [
            "python", "-m", "demucs",
            "--out", str(output_base),
            "--name", model,
            "--mp3",               # output as mp3 for smaller files
            "--mp3-bitrate", "320",
        ]

        if stems == 2:
            cmd += ["--two-stems", "vocals"]  # produces vocals + no_vocals (instrumental)

        cmd.append(str(wav_path))

        proc = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
        )

        # Parse progress from demucs stderr output
        progress_map = {
            "loading": 5,
            "loading mixture": 10,
            "separating": 30,
            "computing": 40,
        }

        for line in proc.stdout:
            line_lower = line.lower().strip()
            for keyword, pct in progress_map.items():
                if keyword in line_lower:
                    asyncio.run_coroutine_threadsafe(
                        broadcast_progress(job_id, pct, "processing", line.strip()),
                        asyncio.get_event_loop(),
                    )
                    break

            # Demucs prints percentage lines like: "  5%|..."
            if "%" in line_lower and "|" in line_lower:
                try:
                    pct_str = line_lower.split("%")[0].strip().split()[-1]
                    raw_pct = int(float(pct_str))
                    # Map 0-100 demucs progress to 30-90 of our progress
                    mapped = 30 + int(raw_pct * 0.60)
                    asyncio.run_coroutine_threadsafe(
                        broadcast_progress(job_id, mapped, "processing"),
                        asyncio.get_event_loop(),
                    )
                except Exception:
                    pass

        proc.wait()

        if proc.returncode != 0:
            jobs[job_id]["status"] = "failed"
            jobs[job_id]["error"] = "Separation model failed. Check logs."
            return

        jobs[job_id]["status"] = "finalising"
        asyncio.run_coroutine_threadsafe(
            broadcast_progress(job_id, 92, "finalising", "Packaging outputs…"),
            asyncio.get_event_loop(),
        )

        # Locate outputs  (demucs writes to: output_base/<model>/<track_stem>/)
        track_name = wav_path.stem
        model_out = output_base / model / track_name

        stems_found = {}
        if stems == 2:
            # Two-stem mode: vocals.mp3 and no_vocals.mp3
            for stem_file in model_out.glob("*.mp3"):
                name = stem_file.stem.lower()
                if name == "vocals":
                    stems_found["vocals"] = str(stem_file)
                elif name in ("no_vocals", "instrumental", "accompaniment"):
                    stems_found["instrumental"] = str(stem_file)
        else:
            for stem_file in model_out.glob("*.mp3"):
                stems_found[stem_file.stem.lower()] = str(stem_file)

        jobs[job_id]["stems"] = stems_found
        jobs[job_id]["status"] = "complete"
        jobs[job_id]["progress"] = 100

        asyncio.run_coroutine_threadsafe(
            broadcast_progress(job_id, 100, "complete", "Stems ready!"),
            asyncio.get_event_loop(),
        )

    except Exception as e:
        jobs[job_id]["status"] = "failed"
        jobs[job_id]["error"] = str(e)
        asyncio.run_coroutine_threadsafe(
            broadcast_progress(job_id, 0, "failed", str(e)),
            asyncio.get_event_loop(),
        )


async def periodic_cleanup():
    """Delete files older than CLEANUP_AFTER_HOURS every hour."""
    while True:
        await asyncio.sleep(3600)
        cutoff = time.time() - (CLEANUP_AFTER_HOURS * 3600)
        for d in [UPLOAD_DIR, OUTPUT_DIR]:
            for item in d.iterdir():
                try:
                    if item.stat().st_mtime < cutoff:
                        if item.is_dir():
                            shutil.rmtree(item)
                        else:
                            item.unlink()
                except Exception:
                    pass
        # Clean completed/failed jobs from memory
        stale = [jid for jid, j in jobs.items() if j.get("created_at", 0) < cutoff]
        for jid in stale:
            jobs.pop(jid, None)


# ── Routes ───────────────────────────────────────────────────────────────────

@app.get("/health")
async def health():
    return {"status": "ok", "model": SEPARATION_MODEL}


@app.post("/api/upload")
async def upload_audio(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    stems: int = 2,
):
    """Accept an audio file and start separation."""
    # Validate extension
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(400, f"Unsupported format '{ext}'. Allowed: {', '.join(ALLOWED_EXTENSIONS)}")

    # Stream file, checking size on-the-fly
    job_id = str(uuid.uuid4())
    upload_path = UPLOAD_DIR / f"{job_id}{ext}"
    total_bytes = 0

    async with aiofiles.open(upload_path, "wb") as f:
        while chunk := await file.read(1024 * 256):  # 256 KB chunks
            total_bytes += len(chunk)
            if total_bytes > MAX_FILE_SIZE_BYTES:
                await f.close()
                upload_path.unlink(missing_ok=True)
                raise HTTPException(413, f"File exceeds {MAX_FILE_SIZE_MB} MB limit")
            await f.write(chunk)

    # Get metadata
    metadata = get_audio_metadata(upload_path)

    # Initialise job
    jobs[job_id] = {
        "id": job_id,
        "filename": file.filename,
        "status": "queued",
        "progress": 0,
        "message": "Queued for processing",
        "metadata": metadata,
        "stems": {},
        "error": None,
        "created_at": time.time(),
        "stems_requested": stems,
    }

    # Kick off background processing
    background_tasks.add_task(process_job, job_id, upload_path, stems)

    return {"job_id": job_id, "metadata": metadata}


async def process_job(job_id: str, upload_path: Path, stems: int):
    """Full processing pipeline for one job."""
    try:
        await broadcast_progress(job_id, 5, "preprocessing", "Converting audio…")

        # Normalise to WAV
        wav_path = UPLOAD_DIR / f"{job_id}_norm.wav"
        ok = await asyncio.get_event_loop().run_in_executor(
            None, preprocess_audio, upload_path, wav_path
        )
        if not ok:
            jobs[job_id]["status"] = "failed"
            jobs[job_id]["error"] = "FFmpeg preprocessing failed"
            await broadcast_progress(job_id, 0, "failed", "Audio conversion failed")
            return

        await broadcast_progress(job_id, 15, "processing", "Loading AI model…")

        # Run Demucs
        output_base = OUTPUT_DIR / job_id
        output_base.mkdir(parents=True, exist_ok=True)

        await run_separation(job_id, wav_path, output_base, stems)

        # Clean up upload files to save space
        upload_path.unlink(missing_ok=True)
        wav_path.unlink(missing_ok=True)

    except Exception as e:
        jobs[job_id]["status"] = "failed"
        jobs[job_id]["error"] = str(e)
        await broadcast_progress(job_id, 0, "failed", str(e))


@app.get("/api/jobs/{job_id}")
async def get_job(job_id: str):
    """Poll job status."""
    job = jobs.get(job_id)
    if not job:
        raise HTTPException(404, "Job not found")
    return job


@app.get("/api/jobs/{job_id}/download/{stem_name}")
async def download_stem(job_id: str, stem_name: str):
    """Download a specific stem."""
    job = jobs.get(job_id)
    if not job:
        raise HTTPException(404, "Job not found")
    if job["status"] != "complete":
        raise HTTPException(400, "Job not complete yet")

    stem_path_str = job["stems"].get(stem_name)
    if not stem_path_str:
        raise HTTPException(404, f"Stem '{stem_name}' not found. Available: {list(job['stems'].keys())}")

    stem_path = Path(stem_path_str)
    if not stem_path.exists():
        raise HTTPException(404, "Stem file missing from disk")

    original_name = Path(job.get("filename", "track")).stem
    download_name = f"{original_name}_{stem_name}.mp3"

    return FileResponse(
        path=stem_path,
        filename=download_name,
        media_type="audio/mpeg",
        headers={"Content-Disposition": f'attachment; filename="{download_name}"'},
    )


@app.get("/api/jobs/{job_id}/stream/{stem_name}")
async def stream_stem(job_id: str, stem_name: str):
    """Stream a stem for in-browser preview."""
    job = jobs.get(job_id)
    if not job or job["status"] != "complete":
        raise HTTPException(404, "Not ready")
    stem_path_str = job["stems"].get(stem_name)
    if not stem_path_str:
        raise HTTPException(404, "Stem not found")
    return FileResponse(path=stem_path_str, media_type="audio/mpeg")


@app.delete("/api/jobs/{job_id}")
async def delete_job(job_id: str):
    """Manual cleanup of a job and its files."""
    job = jobs.pop(job_id, None)
    if not job:
        raise HTTPException(404, "Job not found")
    job_output = OUTPUT_DIR / job_id
    if job_output.exists():
        shutil.rmtree(job_output)
    for ext in ALLOWED_EXTENSIONS:
        for p in [UPLOAD_DIR / f"{job_id}{ext}", UPLOAD_DIR / f"{job_id}_norm.wav"]:
            p.unlink(missing_ok=True)
    return {"deleted": True}


@app.websocket("/ws/{job_id}")
async def websocket_progress(websocket: WebSocket, job_id: str):
    """Real-time progress via WebSocket."""
    await websocket.accept()
    if job_id not in websocket_connections:
        websocket_connections[job_id] = []
    websocket_connections[job_id].append(websocket)

    # Send current state immediately on connect
    if job_id in jobs:
        job = jobs[job_id]
        await websocket.send_text(json.dumps({
            "progress": job.get("progress", 0),
            "status": job.get("status", "unknown"),
            "message": job.get("message", ""),
        }))

    try:
        # Keep alive — client can also send pings
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        if job_id in websocket_connections:
            try:
                websocket_connections[job_id].remove(websocket)
            except ValueError:
                pass
