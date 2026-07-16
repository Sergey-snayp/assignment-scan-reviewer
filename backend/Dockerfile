# --- Build stage ---
FROM node:20-bookworm-slim AS builder

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci

COPY prisma ./prisma/
RUN npx prisma generate

COPY . .
RUN npm run build

# --- Runtime stage ---
FROM node:20-bookworm-slim

ARG SEMGREP_VERSION=1.90.0
ARG OSV_SCANNER_VERSION=2.4.0
ARG TARGETARCH

RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    ca-certificates \
    curl \
    tini \
    python3 \
    python3-pip \
    && rm -rf /var/lib/apt/lists/*

RUN pip3 install --no-cache-dir --break-system-packages semgrep==${SEMGREP_VERSION} \
    && semgrep --version

RUN set -e \
    && curl -fsSL -o /tmp/osv-scanner_linux_${TARGETARCH} \
       "https://github.com/google/osv-scanner/releases/download/v${OSV_SCANNER_VERSION}/osv-scanner_linux_${TARGETARCH}" \
    && curl -fsSL -o /tmp/checksums.txt \
       "https://github.com/google/osv-scanner/releases/download/v${OSV_SCANNER_VERSION}/osv-scanner_SHA256SUMS" \
    && cd /tmp \
    && grep "osv-scanner_linux_${TARGETARCH}" checksums.txt | sha256sum -c - \
    && install -m 755 /tmp/osv-scanner_linux_${TARGETARCH} /usr/local/bin/osv-scanner \
    && rm -f /tmp/osv-scanner_linux_${TARGETARCH} /tmp/checksums.txt

RUN git --version && semgrep --version && osv-scanner --version

RUN npm install -g prisma@5

WORKDIR /app

COPY --from=builder /app/package.json /app/package-lock.json ./
RUN npm ci --omit=dev

COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma ./prisma

COPY docker-entrypoint.sh ./
RUN chmod +x docker-entrypoint.sh

RUN useradd -m -s /bin/sh scanner \
    && chown -R scanner:scanner /app

USER scanner

EXPOSE 3000

ENTRYPOINT ["tini", "--"]
CMD ["./docker-entrypoint.sh"]
