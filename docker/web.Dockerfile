FROM node:22-alpine AS builder
WORKDIR /app
ARG NPM_REGISTRY=http://192.168.178.131:4873/
RUN npm config set registry "$NPM_REGISTRY" && npm config set replace-registry-host always
COPY package.json package-lock.json tsconfig.json .npmrc ./
COPY shared/package.json shared/package.json
COPY server/package.json server/package.json
COPY web/package.json web/package.json
COPY admin/package.json admin/package.json
RUN npm ci --ignore-scripts --include=optional --no-audit --no-fund
COPY shared shared
COPY web web
COPY admin admin
ARG VITE_API_URL=https://assma-api.yappai.de
ENV VITE_API_URL=$VITE_API_URL
# yappio-auth, where people sign in; the sites fetch their tokens there.
ARG VITE_AUTH_ISSUER=https://auth.yappai.de
ENV VITE_AUTH_ISSUER=$VITE_AUTH_ISSUER
# Operator details shown in the imprint.
ARG VITE_LEGAL_NAME=""
ARG VITE_LEGAL_ADDRESS=""
ARG VITE_LEGAL_REPRESENTATIVE=""
ARG VITE_LEGAL_EMAIL=""
ARG VITE_LEGAL_PHONE=""
ARG VITE_LEGAL_REGISTER=""
ARG VITE_LEGAL_VAT_ID=""
# Where this installation publishes its source code (AGPL-3.0).
ARG VITE_SOURCE_URL=""
ENV VITE_LEGAL_NAME=$VITE_LEGAL_NAME \
    VITE_LEGAL_ADDRESS=$VITE_LEGAL_ADDRESS \
    VITE_LEGAL_REPRESENTATIVE=$VITE_LEGAL_REPRESENTATIVE \
    VITE_LEGAL_EMAIL=$VITE_LEGAL_EMAIL \
    VITE_LEGAL_PHONE=$VITE_LEGAL_PHONE \
    VITE_LEGAL_REGISTER=$VITE_LEGAL_REGISTER \
    VITE_LEGAL_VAT_ID=$VITE_LEGAL_VAT_ID \
    VITE_SOURCE_URL=$VITE_SOURCE_URL
RUN npm run build -w shared && npm run build -w web && npm run build -w admin

FROM nginx:alpine AS runtime
ARG VITE_API_URL=https://assma-api.yappai.de
COPY docker/nginx.conf /etc/nginx/templates/default.conf.template
ARG VITE_AUTH_ISSUER=https://auth.yappai.de
ENV ASSMA_API_ORIGIN=$VITE_API_URL
ENV ASSMA_AUTH_ISSUER=$VITE_AUTH_ISSUER
# Only substitute our variable; nginx's own $uri etc. must stay untouched.
ENV NGINX_ENVSUBST_FILTER=ASSMA_
COPY --from=builder /app/web/dist /usr/share/nginx/html
EXPOSE 80

# The admin panel is its own site on its own host; it shares only the API.
FROM nginx:alpine AS admin
ARG VITE_API_URL=https://assma-api.yappai.de
COPY docker/nginx.admin.conf /etc/nginx/templates/default.conf.template
ARG VITE_AUTH_ISSUER=https://auth.yappai.de
ENV ASSMA_API_ORIGIN=$VITE_API_URL
ENV ASSMA_AUTH_ISSUER=$VITE_AUTH_ISSUER
ENV NGINX_ENVSUBST_FILTER=ASSMA_
COPY --from=builder /app/admin/dist /usr/share/nginx/html
EXPOSE 80
