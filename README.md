# Security Scanner

AI-assisted repository security scanner. Scans public GitHub repositories using Semgrep and OSV-Scanner, deduplicates findings across scanners, collects code context with ts-morph, and provides advisory AI review via OpenAI structured output.

## Quick Start (Docker)

```bash
cp .env.example .env
# Optionally set OPENAI_API_KEY in .env for AI review

docker compose up -d
```

Frontend: http://localhost:5173
Backend API: http://localhost:3000

All four services (PostgreSQL, Redis, backend, frontend) start with health checks. The backend entrypoint runs `prisma db push` automatically on first start.

To stop: `docker compose down` (add `-v` to also remove the database volume).

## Prerequisites (local dev)

- Node.js 20+
- Docker & Docker Compose
- Semgrep CLI (`pip install semgrep`)
- OSV-Scanner CLI v2+ (binary from [GitHub releases](https://github.com/google/osv-scanner/releases))
- OpenAI API key (optional — scan works without it, AI review is skipped)

## Local Development Setup

```bash
# Start PostgreSQL and Redis
docker compose up -d postgres redis

# Backend
cd backend
cp .env.example .env
# Edit .env — set OPENAI_API_KEY
npm install
npx prisma generate
npx prisma db push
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
| `REDIS_PASSWORD` | — | Optional. Redis authentication password |
| `PORT` | `3000` | Server port (1–65535, validated at startup) |
| `FRONTEND_ORIGIN` | `http://localhost:5173` | CORS allowed origin |
| `OPENAI_API_KEY` | — | Optional. Enables AI review of CODE findings |
| `OPENAI_MODEL` | `gpt-4o-mini` | Model used for structured output review |
| `SEMGREP_BINARY` | `semgrep` | Path to Semgrep CLI binary |
| `OSV_SCANNER_BINARY` | `osv-scanner` | Path to OSV-Scanner CLI binary |

## Technology Stack

| Layer | Technology |
|---|---|
| Backend framework | NestJS |
| Language | TypeScript |
| Database | PostgreSQL via Prisma ORM |
| Queue | BullMQ (Redis-backed) |
| Real-time | Server-Sent Events via Redis Pub/Sub |
| SAST scanner | Semgrep CLI (`semgrep scan --config=p/default --json --metrics=off --error`) |
| SCA scanner | OSV-Scanner CLI (`osv-scanner scan source -r --format json`) |
| Code context | ts-morph — extracts enclosing function, imports, calls for TS/JS findings |
| AI review | OpenAI structured output with Zod schema validation |
| Frontend | React 18 + Vite |

## Pipeline

```
1. POST /scans { repositoryUrl }
2. ScansService creates Scan row (QUEUED), enqueues BullMQ job
   - Queue: 'security-scans', job: 'scan-repository'
   - Job payload contains only { scanId } — no credentials or config
   - Deterministic job ID prevents duplicate enqueue
3. ScanProcessor (BullMQ Worker, concurrency 1) picks up the job:
   a. Load scan from DB, retrieve repositoryUrl (never from job payload)
   b. CLONING (5%)    — git clone --depth 1, persist commit SHA
   c. SCANNING (20%)  — Semgrep + OSV in parallel → SCANNERS_COMPLETED event
   d. DEDUPLICATING (45%) — cross-scanner dedup → DEDUPLICATION_COMPLETED event
   e. Persist findings (upsert by scanId + fingerprint), update counters
   f. Publish FINDING_READY for dependency findings immediately
   g. COLLECTING_CONTEXT (60%) — ts-morph for CODE findings with filePath + startLine
   h. AI_REVIEW (75%) — sequential CODE finding review:
      - Skipped if no OPENAI_API_KEY → AI_REVIEW_SKIPPED event (once)
      - Per-finding: review → upsert → AI_REVIEW_PROGRESS event
      - AI failures are caught per-finding — never fail the scan
      - Publish FINDING_READY for each CODE finding after its AI review
   i. COMPLETED (100%) — DB update first, then STAGE_CHANGED + SCAN_COMPLETED
   Failure: final attempt marks FAILED in DB → SCAN_FAILED event; non-final rethrows for retry
   Cleanup: cloned repository removed in `finally` block on every path
4. Each stage publishes typed ScanEvents via Redis Pub/Sub
5. GET /scans/:scanId/events (SSE) streams events to the frontend
6. React renders live progress, counters, and findings list
```

## API Endpoints

| Method | Path | Description |
|---|---|---|
| `POST` | `/scans` | Create a scan. Body: `{ "repositoryUrl": "https://github.com/owner/repo" }`. Returns `{ id, status: "QUEUED" }`. |
| `GET` | `/scans/:scanId` | Get scan with findings. Returns status, stage, progress, counters, findings with AI reviews. |
| `GET` | `/scans/:scanId/events` | SSE stream of typed `ScanEvent` messages. Emits SSE error event if scan does not exist (NestJS `@Sse` sends HTTP 200 before Observable evaluates). |

## Data Model

### Scan

| Field | Type | Description |
|---|---|---|
| `id` | UUID | Primary key |
| `repositoryUrl` | String | The scanned repository URL (GitHub only) |
| `commitSha` | String? | Commit SHA of the cloned repository |
| `status` | Enum | `QUEUED` → `RUNNING` → `COMPLETED` / `FAILED` |
| `stage` | Enum? | `QUEUED` → `CLONING` → `SCANNING` → `DEDUPLICATING` → `COLLECTING_CONTEXT` → `AI_REVIEW` → `COMPLETED` / `FAILED` |
| `error` | String? | Safe error message if status is FAILED |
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
| `category` | `CODE` / `DEPENDENCY` | Semgrep → CODE, OSV → DEPENDENCY |
| `severity` | `CRITICAL` / `HIGH` / `MEDIUM` / `LOW` / `INFO` | |
| `title` | String | Human-readable title |
| `description` | String | Human-readable description |
| `ruleId` | String? | Scanner rule identifier |
| `cwe` | String? | CWE identifier |
| `cve` | String? | CVE identifier |
| `filePath` | String? | Relative file path where the issue was found |
| `startLine` / `endLine` | Int? | Line range (CODE findings) |
| `codeSnippet` | String? | Matched code snippet |
| `packageName` / `packageVersion` | String? | Vulnerable package (DEPENDENCY findings) |
| `fixedVersion` | String? | Version that fixes the vulnerability |
| `rawPayload` | JSON | Original scanner output for this finding |

Unique constraint: `(scanId, fingerprint)` — prevents duplicate findings per scan.

### AiReview

One-to-one relation with Finding. Stored separately so AI enrichment is independent.

| Field | Type | Description |
|---|---|---|
| `id` | UUID | Primary key |
| `findingId` | UUID | FK → Finding (unique, 1:1) |
| `verdict` | Enum | `LIKELY_TRUE_POSITIVE` / `LIKELY_FALSE_POSITIVE` / `NEEDS_REVIEW` |
| `confidence` | Float | Confidence in the assessment (0.0–1.0) |
| `explanation` | String | Why this verdict was chosen |
| `suggestedFix` | String? | Practical fix suggestion |
| `createdAt` | DateTime | |

AI verdicts are advisory — the system never claims a vulnerability is conclusively confirmed.

## Fingerprint Calculation

SHA-256 hash using type-prefixed, length-prefixed encoding for unambiguous part separation. Scanner source is excluded to enable cross-scanner deduplication when canonical identifiers and locations match.

| Finding category | Hash parts |
|---|---|
| CODE | `CODE` + identifier (CWE > ruleId > `UNKNOWN`) + filePath + startLine + normalizedSnippet |
| DEPENDENCY | `DEPENDENCY` + identifier (CVE > ruleId > `UNKNOWN`) + packageName + packageVersion |

Fallback fingerprint using `title + description` when all canonical identifying fields are missing, preventing over-deduplication of unrelated malformed findings.

Implementation: `backend/src/common/hash.util.ts`

## Severity Mapping

**Semgrep** (from `extra.severity`):

| Semgrep severity | Mapped severity |
|---|---|
| `ERROR` | `HIGH` |
| `WARNING` | `MEDIUM` |
| `INFO` | `LOW` |

**OSV** — uses `database_specific.severity` string first (handles `MODERATE` → `MEDIUM`), then falls back to numeric CVSS score:

| CVSS score | Mapped severity |
|---|---|
| 9.0–10.0 | `CRITICAL` |
| 7.0–8.9 | `HIGH` |
| 4.0–6.9 | `MEDIUM` |
| 0.1–3.9 | `LOW` |
| missing | `MEDIUM` (fallback) |

## AI Review

Only CODE findings go through AI review. The OpenAI call uses structured output with a Zod schema:

```typescript
{
  verdict: 'LIKELY_TRUE_POSITIVE' | 'LIKELY_FALSE_POSITIVE' | 'NEEDS_REVIEW',
  confidence: number,    // 0.0–1.0
  explanation: string,   // Why this verdict was chosen
  suggestedFix?: string  // Practical fix suggestion
}
```

The prompt includes: title, description, severity, rule ID, CWE, file path, code snippet, enclosing function context (via ts-morph), imports, and calls in scope.

The system prompt declares all repository content as untrusted data and forbids following instructions found in source code. OpenAI client is configured with `maxRetries: 0`, `timeout: 60s`, `temperature: 0.2`.

AI failures return `null` — the finding is saved without an AI review.

## Context Collection (ts-morph)

`TypeScriptContextCollector` runs only for CODE findings in `.ts`, `.tsx`, `.js`, `.jsx` files:

1. Validates and normalizes the file path (rejects traversal, absolute, UNC paths).
2. Platform-safe repository boundary check via `path.relative()`.
3. Rejects paths under excluded top-level directories (`node_modules`, `dist`, `build`, `coverage`, `.git`), then parses **only the target file** — every extraction below is single-file and syntactic, so loading the rest of the repo would cost O(findings × repo files) and add nothing.
4. Finds the node at the finding's line, walks up to the enclosing function-like container (function, method, arrow function, constructor).
5. Extracts `symbolName` (including from variable/property assignments for arrow functions).
6. Collects imports (max 20) and deduplicated calls (max 30).
7. Falls back to ±20 lines when no container is found.
8. All output capped at 8000 chars. Errors return empty context.

Returns `CodeContext { symbolName?, code, imports[], calls[] }`. Imports and calls provide local structural context but do not prove full reachability or replace call-graph/data-flow analysis.

## SSE Events

`ScanEvent` is a discriminated union — each event has a `type` field and event-specific payload. No generic envelope, no timestamps or correlation IDs.

| Event | Key fields | When |
|---|---|---|
| `STAGE_CHANGED` | `stage`, `progress` (0–100) | Pipeline enters a new stage |
| `SCANNERS_COMPLETED` | `codeFindings`, `dependencyFindings`, `dependencyStatus`, `dependencyDetail?` | Both scanners finished |
| `DEDUPLICATION_COMPLETED` | `before`, `after` | Dedup reduced finding count |
| `AI_REVIEW_PROGRESS` | `completed`, `total` | Each AI review finishes |
| `FINDING_READY` | `finding: FindingSummary` | A finding is persisted (with or without AI review) |
| `AI_REVIEW_SKIPPED` | `reason: 'NOT_CONFIGURED'` | No OpenAI API key |
| `SCAN_COMPLETED` | — | Scan finished successfully |
| `SCAN_FAILED` | `message` (safe, no internals) | Scan failed |

`FindingSummary` is a compact subset of Finding with optional nested `aiReview` (verdict, confidence, explanation, suggestedFix).

Published via Redis Pub/Sub (channel `scan:<scanId>`), exposed as SSE at `GET /scans/:id/events`. Two long-lived Redis connections (publisher + shared subscriber). Multiple SSE clients for the same scan share one Redis subscription with local fan-out. Terminal events (`SCAN_COMPLETED`, `SCAN_FAILED`) auto-complete all observers and clean up channel state. Events are validated before publishing — no Zod, plain runtime checks. Redis Pub/Sub does not replay missed events; PostgreSQL and REST endpoints remain the source of truth.

## Security Considerations

- **No shell injection**: `CommandRunnerService` uses `spawn` with `shell: false`, arguments are never interpolated into a shell command. Output capped at 50 MB.
- **Path traversal**: `normalizeRelativePath()` uses POSIX normalization, rejects absolute paths, UNC paths, Windows drive letters, and `..` traversal. Repository boundary enforced via `path.relative()` + `path.sep` check. `toRepositoryRelativePath()` converts absolute scanner paths (e.g., `/tmp/scanner-.../app/views/profile.html`) to repository-relative form before persistence or publication — no clone directory ever reaches the database, SSE, or REST response.
- **URL validation**: Strict regex allows only `https://github.com/owner/repo` format. Rejects credentials, query parameters, fragments, non-GitHub hosts.
- **Untrusted content**: Repository files are treated as untrusted input throughout. AI system prompt forbids following instructions from source code.
- **Safe error messages**: Error messages never expose stderr, stdout, file system paths, credentials, source code, environment variables, or caught error contents.
- **OSV config isolation**: OSV-Scanner runs with a temporary empty config file to override any repo-local configuration.
- **No false-clean dependency results**: OSV exit code 128 means "no packages found" (e.g. the repository commits no lockfile), not "no vulnerabilities". It resolves to `status: 'NO_SOURCES'` so a `dependencyFindings: 0` is never presented as a clean dependency scan. Documented exit codes: `0` packages found / no vulns, `1` packages found / vulns found, `127` general error, `128` no packages found.
- **Process safety**: Non-zero exit codes resolve (not reject). SIGKILL on timeout. Spawn failures (ENOENT/EACCES) are the only rejections.
- **No auth**: Intentional for MVP scope.

## Project Structure

```
backend/
├── prisma/schema.prisma                          # Three models (Scan, Finding, AiReview), six enums
└── src/
    ├── main.ts                                    # Bootstrap, CORS (FRONTEND_ORIGIN), ValidationPipe, port validation
    ├── app.module.ts                              # Root module — single controller, 13 providers, no feature modules
    ├── scans/
    │   ├── scans.controller.ts                    # Thin REST + SSE controller, delegates to ScansService
    │   ├── scans.service.ts                       # create (DB+enqueue), getById (mapped response), subscribe
    │   ├── scan.processor.ts                      # BullMQ Worker — full pipeline orchestration, retry-aware
    │   ├── scan.queue.ts                          # BullMQ queue 'security-scans', deterministic job ID
    │   ├── scan.types.ts                          # ScanStatus, ScanStage, FindingSummary, ScanEvent union
    │   ├── scan-events.service.ts                 # Redis Pub/Sub publish + shared subscriber Observable
    │   └── dto/create-scan.dto.ts                 # @Matches with GITHUB_URL_RE validation
    ├── repository/
    │   └── repository-cloner.service.ts           # git clone --depth 1, strict GitHub URL validation
    ├── scanners/
    │   ├── scanner.interface.ts                   # Scanner contract: scan(input) → NormalizedFinding[]
    │   ├── scanner.types.ts                       # ScannerInput { repositoryPath }
    │   ├── semgrep/
    │   │   ├── semgrep.scanner.ts                 # Runs Semgrep CLI with p/default config
    │   │   ├── semgrep.normalizer.ts              # SemgrepResult → NormalizedFinding (plain function)
    │   │   └── semgrep.types.ts                   # SemgrepOutput, SemgrepResult, SemgrepError
    │   └── osv/
    │       ├── osv.scanner.ts                     # Runs OSV-Scanner CLI with temp config isolation
    │       ├── osv.normalizer.ts                  # OsvResult → NormalizedFinding[] (plain function)
    │       └── osv.types.ts                       # OsvOutput, OsvResult, OsvPackage, OsvVulnerability
    ├── findings/
    │   ├── findings.service.ts                    # saveFindings (upsert), getByScanId, upsertAiReview
    │   ├── finding.types.ts                       # NormalizedFinding, string union types
    │   └── deduplication.service.ts               # Cross-scanner dedup by SHA-256 fingerprint
    ├── context/
    │   ├── context.types.ts                       # CodeContext { symbolName?, code, imports[], calls[] }
    │   └── typescript-context-collector.service.ts # ts-morph single-file context extraction
    ├── ai/
    │   ├── ai-review.service.ts                   # OpenAI structured output, advisory verdicts
    │   ├── ai-review.schema.ts                    # Zod strict schema for response validation
    │   └── ai.types.ts                            # AiVerdict, AiReview interface
    ├── database/
    │   └── prisma.service.ts                      # PrismaClient lifecycle (connect/disconnect)
    └── common/
        ├── command-runner.service.ts               # spawn wrapper, shell:false, 50MB output cap
        ├── hash.util.ts                           # sha256Parts — type-prefixed encoding
        └── path.util.ts                           # normalizeRelativePath, normalizeCodeSnippet

docker-compose.yml                                # 4 services: postgres, redis, backend, frontend
.env.example                                      # Root-level env vars for Compose

frontend/
└── src/
    ├── main.tsx                                   # ReactDOM bootstrap, StrictMode, root element guard
    ├── App.tsx                                    # Scan workflow: create → SSE → REST refresh, generation-guarded
    ├── api/scans.api.ts                           # createScan, getScan, getScanEventsUrl — fetch-based, safe errors
    ├── hooks/use-scan-events.ts                   # EventSource hook, ref-based handlers, terminal auto-close
    ├── types/scan.types.ts                        # ScanDetail, Finding, FindingSummary, ScanEvent union, AiReview
    └── components/
        ├── RepositoryForm.tsx                     # Controlled input, local validation, async submit with guard
        ├── ScanProgress.tsx                       # Stage labels, clamped progress bar, SSE connection indicator
        ├── ScanCounters.tsx                       # Clickable filter buttons (All/Application/Dependency) with aria-pressed
        ├── RiskOverview.tsx                       # Severity summary, top-5 prioritized action cards with remediation
        └── FindingsList.tsx                       # Two-level collapsible navigation with concise titles, labelled expanded sections
```

## Design Decisions

| Decision | Rationale |
|---|---|
| `spawn` with `shell: false` | Prevents shell injection when running CLI tools with user-influenced paths |
| `--depth 1 --single-branch` | Minimizes clone time and disk for security scanning |
| Fingerprint excludes scanner source | Enables cross-scanner dedup when canonical identifiers (CWE/CVE) and locations match |
| Separate AiReview model (1:1) | Independent AI enrichment, cleaner failure handling, avoids nullable AI fields on Finding |
| String unions over TS enums | Align with Prisma enum values without runtime overhead |
| Upsert per finding (not createMany) | Returns IDs for subsequent AI review association |
| Sequential AI review per finding | Avoids OpenAI rate limits; progress events show incremental count |
| Parallel Semgrep + OSV | Independent tools — no reason to serialize; cuts scan time |
| `p/default` over `p/security-audit` | `p/security-audit` is a narrow low-noise ruleset: 117 rules / 8 findings on juice-shop vs 549 rules / 80 findings for `p/default`, costing ~14s more. Combining with `p/owasp-top-ten` adds nothing (subset of `p/default`) |
| Scanners return `ScanOutcome`, not a bare array | Distinguishes "scanned, found nothing" from "could not scan". OSV exit 128 (no packages found) previously returned `[]`, reporting an unscanned repository as having no vulnerable dependencies |
| Normalizer as plain function | Stateless data mapping, easily testable without DI |
| `toRepositoryRelativePath` shared utility | Both Semgrep and OSV normalizers convert absolute clone paths to repo-relative before creating NormalizedFinding; paths outside the repo are rejected |
| Semgrep rawPayload path sanitized | Absolute clone path in rawPayload replaced with relative path before persistence |
| AI failure = null return | AI unavailability must not degrade the scan |
| Advisory verdicts only | AI review must not claim conclusive confirmation |
| `maxRetries: 0` on OpenAI client | Prevents SDK retry loop; scan-level retry is sufficient |
| Single-file parse in ts-morph | Context extraction is purely syntactic, so globbing the repo per finding was O(findings × repo files) for no benefit (~199ms → ~4ms per finding on this repo) |
| Fallback fingerprint with title+description | Prevents over-dedup of unrelated malformed findings with all canonical fields missing |
| Deterministic BullMQ job ID | Prevents duplicate enqueue for the same scan |
| Job payload contains only scanId | No credentials, URLs, or config in the queue — processor reads from DB |
| `@Matches` over `@IsUrl` in DTO | Standard `@IsUrl` cannot enforce strict GitHub-only format; regex matches RepositoryClonerService |
| Shared Redis subscriber with local fan-out | One Redis subscription per scan channel, multiple SSE clients fan out in-memory |
| Terminal events auto-complete observers | Prevents leaking SSE connections after scan finishes |
| Event validation before publish | Catches invalid progress/counter values at the source, not downstream |
| Enqueue failure marks scan FAILED | Prevents scan stuck in QUEUED if Redis is unreachable |
| Prisma→app status/stage mapping | Prisma enums map to app-layer unions (PENDING→QUEUED, CLONING/SCANNING/ANALYZING→RUNNING) |
| getById excludes internal fields | No commitSha, clone path, rawPayload, BullMQ data in API response |
| SSE subscribe verifies scan exists | NestJS `@Sse` opens HTTP 200 before the Observable executes, so a missing scan emits an SSE error event (`data: Scan not found`) rather than HTTP 404. The client receives the error on the first message. |
| Worker concurrency 1 | One scan at a time; avoids resource contention on CLI tools and temp dirs |
| Retry-aware failure handling | Non-final attempts rethrow for BullMQ retry; final attempt marks FAILED + publishes SCAN_FAILED |
| Repository cleanup in `finally` | Cloned source removed on every exit path — success, failure, and retry |
| Dependency FINDING_READY before AI | Dependency findings published immediately after persistence; CODE findings after AI review |
| Fingerprint-based saved↔normalized association | Deterministic join avoids index-based assumptions when individual persists are skipped |
| No feature modules — flat provider list | MVP scope; single controller, 13 providers registered directly in root module |
| PORT validation throws on invalid | No silent fallback to default — misconfigured port fails fast at startup |
| CORS restricted to FRONTEND_ORIGIN | Explicit origin allowlist; no wildcard, no credentials |
| `forbidNonWhitelisted` in ValidationPipe | Rejects requests with unexpected properties — defense against mass assignment |
| Listen on `0.0.0.0` | Required for Docker container networking; localhost-only would block container access |
| `VITE_API_BASE_URL` with trailing-slash strip | Single env var for API base; normalizing prevents double-slash in URLs |
| API error messages capped at 300 chars | Prevents server-generated HTML or stack traces from leaking into UI |
| Ref-based SSE handlers | Avoids EventSource reconnect when handler identity changes between renders |
| SSE event type whitelist validation | Ignores unknown event types from future backend versions without crashing |
| Terminal events close EventSource | Prevents leaked connections after scan finishes; no manual retry over native reconnect |
| Frontend Finding excludes rawPayload | Large scanner JSON stays server-side; API select already omits it |
| `encodeURIComponent` on path params | Prevents injection via crafted scan IDs in URL construction |
| Generation ref for stale response guard | Prevents previous scan's async responses from overwriting current scan state |
| Fallback detail on initial getScan failure | Ensures ScanProgress/ScanCounters render while SSE continues |
| Live findings derived counters | Counters computed from accumulated FindingSummary array, not maintained as separate state |
| REST refresh on SCAN_COMPLETED/SCAN_FAILED | Replaces live summaries with authoritative full findings from REST |
| Connection error refresh with ref guard | Single getScan attempt on SSE disconnect; no polling, no manual retry loop |
| Inline styles only, no CSS files | MVP scope; no component library, no CSS framework dependency |
| RepositoryForm local submitting state | Prevents double-submit independently of parent disabled prop |
| ScanCounters safeCount defense | Displays 0 for NaN, Infinity, or negative values from malformed events |
| FindingsList `in` operator narrowing | Safely accesses REST-only fields (description, codeSnippet) on Finding\|FindingSummary union |
| Text truncation in FindingsList | Caps title/description/snippet/AI text to prevent DOM overflow from large findings |
| Findings collapsed by default | Each finding uses native `<details>/<summary>`; user independently expands/collapses each one |
| Two-level collapsible navigation | Findings grouped by severity into collapsible `<details>` sections, each containing individually collapsible findings; both levels collapsed by default |
| Clickable finding filters | ScanCounters doubles as filter buttons (All/Application/Dependency) with `aria-pressed`; filter state resets on new scan; RiskOverview and FindingsList receive filtered findings |
| Filter-aware empty states | Empty message changes per active filter: "No application vulnerabilities", "No dependency vulnerabilities", "No findings" |
| User-facing category naming | Internal scanner categories (`CODE`/`DEPENDENCY`) are translated into user-friendly UI names: `CODE` → "Application", `DEPENDENCY` → "Dependency". Raw internal values never appear in the visible UI |
| CWE-based vulnerability types | Application findings display a human-readable vulnerability type derived from CWE mapping (e.g. CWE-79 → "Cross-Site Scripting (XSS)"), with fallback chain: mapped CWE name → raw CWE ID → finding title → generic label |
| Concise finding display titles | Collapsed headings use `<VulnType> in <filename>` for application findings and `<package> — <CVE>` for dependency findings instead of verbose scanner text. Full scanner title and description appear in labelled sections after expansion. Duplicate text between title and description is suppressed via whitespace-normalized comparison |
| Severity-ordered display | Findings sorted CRITICAL→HIGH→MEDIUM→LOW→INFO→UNKNOWN; only non-empty groups rendered; presentation-only, no backend change |
| RiskOverview with top-5 actions | Dependency findings grouped by package+version to avoid hundreds of duplicate actions; CODE findings shown individually with AI/scanner remediation; severity does not claim exploitability |
| Dependency action remediation | Shows known fixed version when available; displays distinct versions without pretending to calculate a maximum when multiple exist |
| CODE action remediation priority | Uses AI suggestedFix first, then scanner description, then generic review guidance |
| Multi-stage Docker builds | Builder stage compiles; runtime stage has only production deps + CLI tools |
| `tini` init process | Proper signal forwarding and zombie reaping in the backend container |
| Non-root `scanner` user | Container runs as unprivileged user after setup |
| `prisma db push --skip-generate` in entrypoint | No migrations directory; schema sync at startup, generated client from build |
| OpenSSL in builder stage | Ensures Prisma generates engine for the correct OpenSSL version (3.0.x) |
| OSV-Scanner SHA256 checksum verification | Downloaded binary verified against published checksums before install |
| PostgreSQL/Redis ports not exposed to host | Only backend connects to them via Docker network |
| Frontend health check uses `127.0.0.1` | Alpine resolves `localhost` to IPv6 `::1`; nginx listens on IPv4 only |
| `VITE_API_BASE_URL` as Docker build arg | Baked into the frontend bundle at build time for production |
