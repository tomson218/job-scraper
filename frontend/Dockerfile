# Frontend: build React (Vite) -> static files served by nginx, which forwards /api to the backend.
# Build from the project root:  docker compose build frontend

# ---------- 1) build
FROM node:22-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
# The API address as the browser sees it – overrides the value from frontend/.env (Vite: environment variables win).
ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
RUN npm run build

# ---------- 2) serving: only the built files (no Node.js or node_modules) on the smallest nginx image.
# alpine-slim = nginx without the extra modules (njs, geoip, image-filter, xslt) that we do not use;
# template support (envsubst in /etc/nginx/templates) stays.
FROM nginx:1.27-alpine-slim

# The template is processed when the container starts (envsubst) -> /etc/nginx/conf.d/default.conf
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

# Where nginx forwards /api requests (the service name from docker-compose.yml).
ENV API_UPSTREAM=http://backend:5055

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
