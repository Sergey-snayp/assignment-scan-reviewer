#!/bin/sh
set -eu

echo "Initializing database schema..."
prisma db push --skip-generate
echo "Database schema ready"

exec node dist/main.js
