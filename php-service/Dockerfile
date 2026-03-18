# ── Build stage (install composer deps) ──────────────────────────────────────
FROM composer:2.7 AS builder
WORKDIR /app
COPY composer.json ./
RUN composer install --no-dev --optimize-autoloader --no-scripts

# ── Runtime stage ─────────────────────────────────────────────────────────────
FROM php:8.2-fpm-alpine AS runtime
WORKDIR /app

# Install nginx to serve the PHP app
RUN apk add --no-cache nginx && \
    adduser -D -u 1000 appuser

COPY --from=builder /app/vendor ./vendor
COPY src/   ./src/
COPY public/ ./public/

# Nginx config
COPY nginx.conf /etc/nginx/nginx.conf

# Permissions
RUN chown -R appuser:appuser /app /var/lib/nginx /var/log/nginx /run

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:8080/health || exit 1

# Start both nginx and php-fpm
CMD sh -c "php-fpm -D && nginx -g 'daemon off;'"
