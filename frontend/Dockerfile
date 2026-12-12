# ---- Stage 1: test and build the static site --------------------------------
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# "/api" = same origin: nginx forwards it to the backend, so no CORS is needed.
ARG VITE_API_URL=/api
ENV VITE_API_URL=$VITE_API_URL

RUN npm test && npm run build

# ---- Stage 2: serve it with nginx (runs as a non-root user) -----------------
FROM nginxinc/nginx-unprivileged:1.27-alpine

COPY nginx/security-headers.conf /etc/nginx/security-headers.conf
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 8080
