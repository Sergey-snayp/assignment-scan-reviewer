# Security Scanner

AI-assisted repository security scanner. Scans public Git repositories using Semgrep and OSV-Scanner, deduplicates findings, collects code context with ts-morph, and reviews code findings with OpenAI.

## Prerequisites

- Node.js 20+
- Docker & Docker Compose
- Semgrep CLI (`pip install semgrep`)
- OSV-Scanner CLI (`go install github.com/google/osv-scanner/cmd/osv-scanner@latest`)
- OpenAI API key

## Setup

```bash
# Start PostgreSQL and Redis
docker compose up -d

# Backend
cd backend
cp .env.example .env
# Edit .env with your OPENAI_API_KEY
npm install
npx prisma generate
npx prisma migrate dev --name init
npm run start:dev

# Frontend (separate terminal)
cd frontend
npm install
npm run dev
```

## Usage

1. Open http://localhost:5173
2. Enter a public repository URL
3. Watch live progress via SSE
4. Review findings with AI assessments

## Architecture

```
POST /scans → BullMQ job → clone → [semgrep, osv] parallel
→ normalize → dedup → ts-morph context → AI review → save → SSE
```
