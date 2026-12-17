#!/bin/sh
# Vercel build. Only production builds apply database migrations, so preview builds never change live data.
set -e
npx prisma generate
if [ "$VERCEL_ENV" = "production" ]; then
  # migrations need the direct (unpooled) connection when the database provides one
  DATABASE_URL="${DATABASE_URL_UNPOOLED:-$DATABASE_URL}" npx prisma migrate deploy
fi
npx next build
