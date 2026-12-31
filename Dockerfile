FROM node:22-slim AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/lib ./lib
COPY --from=builder /app/content ./content
COPY --from=builder /app/config.example.json ./config.example.json
COPY --from=builder /app/server.js ./server.js
COPY --from=builder /app/themes.js ./themes.js
COPY --from=builder /app/slug.js ./slug.js
COPY --from=builder /app/calendar.js ./calendar.js
EXPOSE 3000
VOLUME ["/app/content", "/app/data"]
CMD ["node", "server.js"]
