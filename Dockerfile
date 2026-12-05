# syntax=docker/dockerfile:1

# ---------- build ----------
FROM node:24-bookworm-slim AS build
WORKDIR /app

ENV NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_FETCH_RETRIES=10 \
    NPM_CONFIG_FETCH_TIMEOUT=600000

# Install dependencies first so the build layer is cached when only source changes.
COPY package.json package-lock.json ./
# Persist the npm cache between builds and tolerate slow registry reads.
RUN --mount=type=cache,target=/root/.npm \
    npm ci --prefer-offline --no-audit --no-fund

COPY . .

# Vite inlines VITE_* variables at build time. The Supabase anon key is public;
# never pass SUPABASE_SERVICE_ROLE_KEY or any other server-side secret here.
ARG VITE_SUPABASE_URL=
ARG VITE_SUPABASE_ANON_KEY=
ARG VITE_APP_ENV=production
ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL \
    VITE_SUPABASE_ANON_KEY=$VITE_SUPABASE_ANON_KEY \
    VITE_APP_ENV=$VITE_APP_ENV

# Fail the image build instead of shipping a bundle that cannot reach Supabase.
# Only the public URL and anon key belong here; never pass a service-role key.
RUN set -eu; \
    if [ -z "${VITE_SUPABASE_URL}" ] || [ -z "${VITE_SUPABASE_ANON_KEY}" ]; then \
      echo "ERROR: VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are required build args." >&2; \
      echo "Pass the public anon key only; never pass SUPABASE_SERVICE_ROLE_KEY." >&2; \
      exit 1; \
    fi; \
    case "${VITE_SUPABASE_URL}" in \
      *placeholder*|*your-project-ref*) \
        echo "ERROR: VITE_SUPABASE_URL is still a placeholder. Set the real project URL." >&2; \
        exit 1; \
        ;; \
    esac; \
    npm run build \
 && find dist -type f -name '*.map' -delete

# ---------- runtime ----------
FROM nginxinc/nginx-unprivileged:1.27-alpine AS runtime

# curl is used by the health check. The unprivileged image runs as UID 101
# (nginx) on port 8080 with pid/temp paths under /tmp.
USER root
RUN apk add --no-cache curl && rm -f /etc/nginx/conf.d/default.conf
USER nginx

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
RUN nginx -t
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD curl -fsS http://127.0.0.1:8080/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]