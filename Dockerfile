FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.28-alpine
ENV NGINX_ENVSUBST_FILTER=^CHAT_BACKEND_URL$
COPY --chmod=755 docker/19-chat-backend.envsh /docker-entrypoint.d/19-chat-backend.envsh
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
