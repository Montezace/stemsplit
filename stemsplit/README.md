# 🎛 StemSplit

**AI-powered music stem separation.** Upload any audio file and get high-quality isolated stems — vocals and instrumental/beat — in seconds, powered by Meta's [Demucs](https://github.com/facebookresearch/demucs) model.

![StemSplit UI](https://via.placeholder.com/900x500/040407/7c6af7?text=StemSplit)

---

## ✨ Features

| Feature | Status |
|---|---|
| Drag & drop audio upload (MP3, WAV, FLAC, M4A, AAC) | ✅ |
| AI separation via Demucs `htdemucs` (2-stem: vocals + instrumental) | ✅ |
| Real-time WebSocket progress with animated UI | ✅ |
| In-browser audio preview for each stem | ✅ |
| One-click download per stem (320 kbps MP3) | ✅ |
| Automatic temp file cleanup | ✅ |
| 4-stem mode (vocals / drums / bass / other) | ✅ (API flag) |
| Dark mode, glassmorphism UI | ✅ |
| Mobile-first responsive layout | ✅ |
| Model swap without code changes | ✅ (env var) |
| GPU acceleration | ✅ (auto-detected) |

---

## 🗂 Project Structure

```
stemsplit/
├── backend/              # Python FastAPI
│   ├── main.py           # All routes, WebSocket, processing pipeline
│   ├── requirements.txt
│   ├── Dockerfile
│   ├── railway.toml      # Railway deploy config
│   └── .env.example
│
├── frontend/             # Next.js + TypeScript + Tailwind
│   ├── pages/
│   │   ├── _app.tsx
│   │   ├── _document.tsx
│   │   └── index.tsx     # Main page / state machine
│   ├── components/
│   │   ├── UploadZone.tsx     # Drag & drop upload
│   │   ├── ProcessingView.tsx # Animated progress
│   │   ├── ResultsView.tsx    # Stem results layout
│   │   └── StemPlayer.tsx     # Audio player per stem
│   ├── lib/
│   │   └── api.ts         # Typed API client + utilities
│   ├── styles/
│   │   └── globals.css
│   ├── Dockerfile
│   ├── vercel.json
│   └── .env.example
│
├── docker-compose.yml    # Full-stack local dev
└── README.md
```

---

## 🚀 Quick Start (Local)

### Prerequisites

- **Node.js** 20+
- **Python** 3.10+
- **FFmpeg** installed system-wide (`brew install ffmpeg` / `apt install ffmpeg`)
- (Optional) NVIDIA GPU + CUDA for fast separation

### 1. Clone

```bash
git clone https://github.com/yourname/stemsplit.git
cd stemsplit
```

### 2. Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate

pip install -r requirements.txt

# Copy and edit env
cp .env.example .env

# Pre-download model weights (~800 MB, one-time)
python -c "from demucs.pretrained import get_model; get_model('htdemucs')"

# Start dev server
uvicorn main:app --reload --port 8000
```

Backend runs at `http://localhost:8000`. Docs at `http://localhost:8000/docs`.

### 3. Frontend

```bash
cd frontend
npm install

# Copy and edit env
cp .env.example .env.local
# Set: NEXT_PUBLIC_API_URL=http://localhost:8000

npm run dev
```

Frontend runs at `http://localhost:3000`.

---

## 🐳 Docker Compose (Easiest)

```bash
docker compose up --build
```

- Frontend: `http://localhost:3000`
- Backend: `http://localhost:8000`

> **GPU support:** uncomment the `deploy.resources` block in `docker-compose.yml` if you have an NVIDIA GPU + nvidia-container-toolkit.

---

## 🌐 Deployment

### Frontend → Vercel

1. Push to GitHub
2. Import at [vercel.com](https://vercel.com)
3. Set environment variable:
   - `NEXT_PUBLIC_API_URL` = your Railway backend URL
4. Deploy

### Backend → Railway

1. Create a new Railway project
2. Add a service from your GitHub repo, root dir: `backend`
3. Set environment variables (see `.env.example`)
4. Railway auto-detects the `Dockerfile`
5. Add a **Volume** mounted at `/app/tmp` for persistent temp storage

### Backend → Render

1. New Web Service → connect repo → root: `backend`
2. Build Command: `pip install -r requirements.txt`
3. Start Command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
4. Add a Disk at `/app/tmp`

> ⚠️ Free-tier Render/Railway instances have limited RAM (~512 MB). Demucs needs **2–4 GB RAM** minimum. Upgrade to at least the $5–7/month plan, or use a GPU instance for best performance.

---

## 🔌 API Reference

### `POST /api/upload`

Upload an audio file and start separation.

**Request:** `multipart/form-data`
- `file` — audio file (MP3, WAV, FLAC, M4A, AAC)
- `stems` (query param) — `2` (vocals + instrumental) or `4` (full stems)

**Response:**
```json
{
  "job_id": "uuid",
  "metadata": {
    "duration": 213.4,
    "size_bytes": 8721408,
    "bitrate": 320000,
    "format": "mp3",
    "sample_rate": 44100,
    "channels": 2,
    "codec": "mp3"
  }
}
```

### `GET /api/jobs/{job_id}`

Poll job status.

```json
{
  "id": "uuid",
  "filename": "track.mp3",
  "status": "complete",
  "progress": 100,
  "message": "Stems ready!",
  "stems": {
    "vocals": "/path/to/vocals.mp3",
    "instrumental": "/path/to/no_vocals.mp3"
  },
  "error": null
}
```

**Status values:** `queued` → `preprocessing` → `processing` → `finalising` → `complete` | `failed`

### `GET /api/jobs/{job_id}/stream/{stem_name}`

Stream a stem for browser audio playback.

### `GET /api/jobs/{job_id}/download/{stem_name}`

Download a stem as an MP3 attachment.

### `DELETE /api/jobs/{job_id}`

Delete job and clean up files.

### `WS /ws/{job_id}`

WebSocket for real-time progress:
```json
{ "progress": 45, "status": "processing", "message": "Separating stems…" }
```

---

## ⚙️ Configuration

| Variable | Default | Description |
|---|---|---|
| `MAX_FILE_SIZE_MB` | `100` | Max upload size |
| `SEPARATION_MODEL` | `htdemucs` | Demucs model name |
| `CLEANUP_AFTER_HOURS` | `2` | Auto-delete temp files after N hours |

### Available Models

| Model | Quality | Speed | Notes |
|---|---|---|---|
| `htdemucs` | ⭐⭐⭐⭐ | Fast | Default, great for all genres |
| `htdemucs_ft` | ⭐⭐⭐⭐⭐ | Slower | Fine-tuned, best quality |
| `mdx_extra` | ⭐⭐⭐⭐ | Medium | MDX-Net, strong vocals |
| `mdx_extra_q` | ⭐⭐⭐ | Fastest | Quantized, low RAM |

Change model by setting `SEPARATION_MODEL=htdemucs_ft` in your environment.

---

## 🏗 Architecture

```
Browser
  │
  ├─ POST /api/upload ──────────────► FastAPI
  │    (multipart, streamed)              │
  │                                       ├─ Validate + stream to disk
  │                                       ├─ FFmpeg: normalize to WAV
  │ ◄─── {job_id} ─────────────────────  └─ Enqueue background task
  │
  ├─ WS /ws/{job_id} ──────────────► WebSocket handler
  │    (live progress updates)            │
  │ ◄─── {progress, status} ──────────   └─ Demucs progress → broadcast
  │
  ├─ GET /api/jobs/{id} ───────────► Poll fallback (every 3s)
  │
  └─ GET /stream/{stem} ───────────► FileResponse (streaming)
       /download/{stem}
```

**Background pipeline per job:**
1. Validate file extension + size
2. Stream upload to `tmp/uploads/`
3. FFmpeg → normalize to 44100 Hz stereo WAV
4. Demucs separation (thread pool, non-blocking)
5. Output MP3s at 320 kbps → `tmp/outputs/{job_id}/`
6. WebSocket broadcast: `complete`
7. Cleanup scheduler deletes files after 2 hours

---

## 🔮 Roadmap / Advanced Features

- [ ] 4-stem UI (drums, bass panels)
- [ ] YouTube URL import via `yt-dlp`
- [ ] BPM + musical key detection via `librosa`
- [ ] Waveform visualization via `wavesurfer.js`
- [ ] Redis job queue for horizontal scaling
- [ ] User accounts + saved history (Supabase)
- [ ] Stripe paywall for large files / batch
- [ ] API keys for developer access
- [ ] Batch ZIP download

---

## 📄 License

MIT. Uses [Demucs](https://github.com/facebookresearch/demucs) (MIT) by Meta AI Research.
