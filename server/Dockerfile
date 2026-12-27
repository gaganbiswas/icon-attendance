FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY migrations ./migrations
# Clock-in photos; mount a volume here.
RUN mkdir -p storage && chown node:node storage
USER node
EXPOSE 4100
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -q -O /dev/null "http://127.0.0.1:${PORT:-4100}/health" || exit 1
CMD ["node", "src/index.ts"]
