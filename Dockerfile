# One container serves the game server and the browser version.
FROM node:22-slim
WORKDIR /app
COPY . .
RUN npm ci && EXPO_OFFLINE=1 npm run build:web
ENV NODE_ENV=production PORT=8787 DATA_DIR=/data
VOLUME /data
EXPOSE 8787
CMD ["npx", "tsx", "server/src/index.ts"]
