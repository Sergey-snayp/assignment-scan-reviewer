# Security Scanner

AI-assisted repository security scanner. Scans public Git repositories using Semgrep and OSV-Scanner, deduplicates findings, collects code context with ts-morph, and reviews code findings via OpenAI structured output.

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
# Edit .env — set OPENAI_API_KEY
npm install
npx prisma generate
npx prisma migrate dev --name init
npm run start:dev

# Frontend (separate terminal)
cd frontend
npm install
npm run dev
```

Backend: http://localhost:3000
Frontend: http://localhost:5173

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | `postgresql://scanner:scanner@localhost:5432/scanner` | PostgreSQL connection string |
| `REDIS_HOST` | `localhost` | Redis host for BullMQ and pub/sub |
| `REDIS_PORT` | `6379` | Redis port |
| `OPENAI_API_KEY` | — | Required for AI review of code findings |
| `OPENAI_MODEL` | `gpt-4o-mini` | Model used for structured output review |

## Technology Stack

| Layer | Technology |
|---|---|
| Backend framework | NestJS |
| Language | TypeScript |
| Database | PostgreSQL via Prisma ORM |
| Queue | BullMQ (Redis-backed) |
| Real-time | Server-Sent Events via Redis Pub/Sub |
| SAST scanner | Semgrep CLI (`semgrep scan --json --config auto`) |
| SCA scanner | OSV-Scanner CLI (`osv-scanner --json -r`) |
| Code context | ts-morph — extracts enclosing function/class for TS/JS findings |
| AI review | OpenAI structured output with Zod schema validation |
| Frontend | React 18 + Vite |

## Pipeline

```
1. POST /scans { repositoryUrl }
2. ScansService creates Scan row (PENDING), enqueues BullMQ job
3. ScanProcessor picks up the job:
   a. CLONING  — git clone --depth 1 into temp dir
   b. SCANNING — Semgrep + OSV-Scanner run in parallel
   c. Normalize — scanner-specific output → NormalizedFinding[]
   d. Deduplicate — by SHA-256 fingerprint
   e. ANALYZING — for each CODE finding:
      - ts-morph collects context (snippet ±10 lines, enclosing function)
      - OpenAI reviews with structured output (explanation, suggestion, severity, confidence)
      - AI failures are caught — they never fail the scan
   f. Save all findings to PostgreSQL
   g. COMPLETED
4. Each step publishes ScanEvent via Redis Pub/Sub
5. GET /scans/:id/events (SSE) streams events to the frontend
6. React renders live progress, counters, and findings list
```

## API Endpoints

| Method | Path | Description |
|---|---|---|
| `POST` | `/scans` | Create a scan. Body: `{ "repositoryUrl": "https://..." }`. Returns `Scan` object. |
| `GET` | `/scans/:id` | Get scan status. |
| `GET` | `/scans/:id/findings` | Get all findings for a completed scan. Ordered by severity then creation time. |
| `GET` | `/scans/:id/events` | SSE stream. Each message is a `ScanEvent` JSON. Connection closes on COMPLETED/FAILED. |

## Data Model

### Scan

| Field | Type | Description |
|---|---|---|
| `id` | UUID | Primary key |
| `repositoryUrl` | String | The scanned repository URL |
| `status` | String | `PENDING` → `CLONING` → `SCANNING` → `ANALYZING` → `COMPLETED` / `FAILED` |
| `error` | String? | Error message if status is FAILED |
| `createdAt` | DateTime | |
| `updatedAt` | DateTime | |
| `completedAt` | DateTime? | Set when status becomes COMPLETED |

### Finding

| Field | Type | Description |
|---|---|---|
| `id` | UUID | Primary key |
| `scanId` | UUID | FK → Scan |
| `fingerprint` | String | SHA-256 hash for deduplication. Unique per scan. |
| `source` | `SEMGREP` / `OSV` | Which scanner produced this finding |
| `type` | `CODE` / `DEPENDENCY` | Semgrep → CODE, OSV → DEPENDENCY |
| `severity` | `CRITICAL` / `HIGH` / `MEDIUM` / `LOW` / `INFO` | |
| `title` | String | Rule ID (Semgrep) or "GHSA-xxx: summary" (OSV) |
| `description` | String | Human-readable description |
| `filePath` | String? | File where the issue was found |
| `startLine` / `endLine` | Int? | Line range (CODE findings) |
| `snippet` | String? | Matched code (Semgrep `extra.lines`) |
| `ruleId` | String? | Semgrep check_id |
| `packageName` / `packageVersion` | String? | Vulnerable package (DEPENDENCY findings) |
| `fixedVersion` | String? | Version that fixes the vulnerability |
| `cveIds` | String[] | CVE identifiers from OSV aliases |
| `aiExplanation` | String? | AI-generated explanation |
| `aiSuggestion` | String? | AI-generated fix suggestion |
| `aiSeverity` | String? | AI-adjusted severity |
| `aiConfidence` | Float? | AI confidence 0.0–1.0 |
| `contextSnippet` | String? | Code context window (±10 lines) |

Unique constraint: `(scanId, fingerprint)` — prevents duplicate findings per scan.

## Fingerprint Calculation

Deterministic SHA-256 hash with null-byte separator between parts:

| Finding type | Hash input |
|---|---|
| CODE (Semgrep) | `SEMGREP` + `check_id` + `path` + `start.line` |
| DEPENDENCY (OSV) | `OSV` + `package.name` + `package.version` + `vulnerability.id` |

Implementation: `backend/src/common/hash.util.ts`

## Severity Mapping

**Semgrep** (from `extra.severity`):

| Semgrep severity | Mapped severity |
|---|---|
| `ERROR` | `HIGH` |
| `WARNING` | `MEDIUM` |
| `INFO` | `LOW` |

**OSV** (from CVSS v3 score):

| CVSS score | Mapped severity |
|---|---|
| 9.0–10.0 | `CRITICAL` |
| 7.0–8.9 | `HIGH` |
| 4.0–6.9 | `MEDIUM` |
| 0.1–3.9 | `LOW` |
| 0 or missing | `MEDIUM` (fallback) |

## AI Review

Only CODE findings go through AI review. The OpenAI call uses structured output with a Zod schema (`backend/src/ai/ai-review.schema.ts`):

```typescript
{
  explanation: string,       // What the vulnerability is and its impact
  suggestion: string,        // Concrete fix
  adjustedSeverity: enum,    // AI may up/downgrade severity
  confidence: number,        // 0.0–1.0
  isFalsePositive: boolean   // Whether this is likely noise
}
```

The prompt includes: rule ID, severity, description, file path, code snippet (±10 lines), and the enclosing function text (if TS/JS, via ts-morph).

AI failures are caught per-finding. If the API call fails, the finding is saved without AI fields.

## Context Collection (ts-morph)

`TypescriptContextCollectorService` runs only for CODE findings:

1. Resolves the file path with traversal protection (`safeJoin`).
2. Extracts ±10 lines around the finding as the `snippet`.
3. For `.ts`, `.tsx`, `.js`, `.jsx` files — uses ts-morph to find the enclosing function/method/arrow function and class name at the finding's start line.
4. Returns `CodeContext { snippet, enclosingFunction?, enclosingClassName? }`.
5. ts-morph failures fall back to raw snippet only.

## SSE Events

Each event is a JSON `ScanEvent`:

```typescript
{
  scanId: string,
  status: "PENDING" | "CLONING" | "SCANNING" | "ANALYZING" | "COMPLETED" | "FAILED",
  step?: "CLONE" | "SEMGREP" | "OSV" | "DEDUP" | "CONTEXT" | "AI_REVIEW" | "SAVE",
  progress?: { totalFindings?: number, analyzedFindings?: number },
  error?: string,
  timestamp: string
}
```

Published via Redis Pub/Sub (channel `scan:<scanId>`), exposed as SSE at `GET /scans/:id/events`. The frontend's `useScanEvents` hook connects to EventSource and closes on COMPLETED/FAILED.

## Security Considerations

- **No shell injection**: `CommandRunnerService` uses `execFile` (not `exec`), so arguments are never interpolated into a shell command.
- **Path traversal**: `safeJoin()` resolves and checks that the result stays within the base directory.
- **URL validation**: `CreateScanDto` uses `class-validator` `@IsUrl` with protocol whitelist (`http`, `https`). `RepositoryClonerService` re-validates the protocol before cloning.
- **Untrusted content**: Repository files are read by ts-morph and Semgrep but never executed. Clone uses `--depth 1 --single-branch`.
- **No auth**: intentional for MVP scope.

## Project Structure

```
backend/
├── prisma/schema.prisma                          # Data model
└── src/
    ├── main.ts                                    # Bootstrap, CORS, ValidationPipe
    ├── app.module.ts                              # Root module, BullMQ config, all providers
    ├── scans/
    │   ├── scans.controller.ts                    # REST + SSE endpoints (no business logic)
    │   ├── scans.service.ts                       # Scan CRUD, enqueues BullMQ jobs
    │   ├── scan.processor.ts                      # BullMQ WorkerHost — orchestrates the pipeline
    │   ├── scan.queue.ts                          # Queue name constant
    │   ├── scan-events.service.ts                 # Redis Pub/Sub publish + Observable subscribe
    │   ├── scan.types.ts                          # ScanStatus, ScanStep, ScanEvent, ScanProgress
    │   └── dto/create-scan.dto.ts                 # Validated input DTO
    ├── repository/
    │   └── repository-cloner.service.ts           # git clone --depth 1 + cleanup
    ├── scanners/
    │   ├── scanner.interface.ts                   # Scanner contract (name + scan method)
    │   ├── scanner.types.ts                       # ScannerResult { findings, errors }
    │   ├── semgrep/
    │   │   ├── semgrep.scanner.ts                 # Runs semgrep CLI, delegates to normalizer
    │   │   ├── semgrep.normalizer.ts              # SemgrepResult[] → NormalizedFinding[]
    │   │   └── semgrep.types.ts                   # SemgrepOutput, SemgrepResult, SemgrepError
    │   └── osv/
    │       ├── osv.scanner.ts                     # Runs osv-scanner CLI, delegates to normalizer
    │       ├── osv.normalizer.ts                  # OsvResult[] → NormalizedFinding[]
    │       └── osv.types.ts                       # OsvOutput, OsvResult, OsvPackage, OsvVulnerability
    ├── findings/
    │   ├── findings.service.ts                    # Bulk save + query by scanId
    │   ├── finding.types.ts                       # NormalizedFinding, EnrichedFinding, enums
    │   └── deduplication.service.ts               # Dedup by fingerprint (Map-based)
    ├── context/
    │   ├── context.types.ts                       # CodeContext { snippet, enclosingFunction?, ... }
    │   └── typescript-context-collector.service.ts # ts-morph context extraction
    ├── ai/
    │   ├── ai-review.service.ts                   # OpenAI structured output call
    │   ├── ai-review.schema.ts                    # Zod schema for response validation
    │   └── ai.types.ts                            # AiReviewResult interface
    ├── database/
    │   └── prisma.service.ts                      # PrismaClient lifecycle (connect/disconnect)
    └── common/
        ├── command-runner.service.ts               # execFile wrapper with timeout
        ├── hash.util.ts                           # fingerprint() — SHA-256 with separator
        └── path.util.ts                           # safeJoin(), toRelativePath()

frontend/
└── src/
    ├── main.tsx                                   # ReactDOM entry
    ├── App.tsx                                    # Root component — form, progress, findings
    ├── api/scans.api.ts                           # fetch-based API client (createScan, getFindings, sseUrl)
    ├── hooks/use-scan-events.ts                   # EventSource hook → { status, step, progress, error }
    ├── types/scan.types.ts                        # Frontend type definitions (mirrors backend)
    └── components/
        ├── RepositoryForm.tsx                     # URL input + submit button
        ├── ScanProgress.tsx                       # Status label + step + error display
        ├── ScanCounters.tsx                       # Total / critical / high / medium / low counters
        └── FindingsList.tsx                       # Finding cards with AI assessment sections
```

## Design Decisions

| Decision | Rationale |
|---|---|
| `execFile` over `exec` | Prevents shell injection when running CLI tools with user-influenced paths |
| `--depth 1 --single-branch` | Minimizes clone time and disk for security scanning |
| Fingerprint-based dedup | Same rule + same file + same line = same finding across scanners |
| Sequential AI review per finding | Avoids OpenAI rate limits; progress events show incremental count |
| Parallel Semgrep + OSV | Independent tools — no reason to serialize; cuts scan time |
| Redis Pub/Sub for SSE (not BullMQ events) | Simpler than wiring BullMQ progress events to HTTP; decoupled from queue |
| Normalizer as separate class from Scanner | Scanner handles CLI execution + error recovery; Normalizer handles data mapping |
| `EnrichedFinding extends NormalizedFinding` | Single type flows through save — AI fields are optional |
| AI failure = swallowed error | Spec requirement: AI unavailability must not degrade the scan |
| `skipDuplicates: true` on `createMany` | Prisma-level safety net for the `(scanId, fingerprint)` unique constraint |
