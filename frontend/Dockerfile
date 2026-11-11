# Frontend: build React (Vite) -> statyczne pliki serwowane przez nginx, który przekazuje /api do backendu.
# Budowanie z głównego folderu:  docker compose build frontend

# ---------- 1) build
FROM node:22-slim AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
# Adres API widziany przez przeglądarkę – nadpisuje wartość z frontend/.env (Vite: zmienne środowiska mają pierwszeństwo).
ARG VITE_API_BASE_URL=/api
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
RUN npm run build

# ---------- 2) serwowanie
FROM nginx:1.27-alpine

# Szablon jest przetwarzany przy starcie kontenera (envsubst) -> /etc/nginx/conf.d/default.conf
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

# Dokąd nginx przekazuje zapytania /api (nazwa usługi z docker-compose.yml).
ENV API_UPSTREAM=http://backend:5055

EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
