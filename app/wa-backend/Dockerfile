# Stage 1: Build contracts
FROM node:26-alpine AS contracts-builder
WORKDIR /build/contracts
COPY contracts/package.json contracts/package-lock.json ./
RUN npm ci
COPY contracts/src ./src
COPY contracts/tsconfig.json ./
COPY contracts/websocket.js ./
RUN npm run build

# Stage 2: Build wa-backend
# Mirror repo layout so ../contracts resolves correctly from /build/wa-backend
FROM node:26-alpine AS build

WORKDIR /build/contracts
COPY --from=contracts-builder /build/contracts/package.json .
COPY --from=contracts-builder /build/contracts/package-lock.json .
COPY --from=contracts-builder /build/contracts/websocket.js .
COPY --from=contracts-builder /build/contracts/dist ./dist
RUN npm ci --omit=dev

WORKDIR /build/wa-backend
COPY wa-backend/package.json wa-backend/package-lock.json ./
RUN npm ci
COPY wa-backend/tsconfig.json ./
COPY wa-backend/src ./src
COPY wa-backend/public ./public
RUN npm run build

# Stage 3: Production
FROM node:26-alpine AS runtime
ENV NODE_ENV=production

RUN npm install -g npm@12.0.2 brace-expansion@5.0.9 && \
    rm -rf /usr/local/lib/node_modules/npm/node_modules/brace-expansion && \
    cp -R /usr/local/lib/node_modules/brace-expansion /usr/local/lib/node_modules/npm/node_modules/brace-expansion && \
    npm cache clean --force

WORKDIR /build/contracts
COPY --from=contracts-builder /build/contracts/package.json .
COPY --from=contracts-builder /build/contracts/package-lock.json .
COPY --from=contracts-builder /build/contracts/websocket.js .
COPY --from=contracts-builder /build/contracts/dist ./dist
RUN npm ci --omit=dev

WORKDIR /build/wa-backend
COPY wa-backend/package.json wa-backend/package-lock.json ./
RUN npm ci --omit=dev

COPY --from=build /build/wa-backend/dist ./dist
COPY --from=build /build/wa-backend/public ./public

RUN chown -R node:node /build

USER node

EXPOSE 3000
CMD ["node", "--import", "./dist/tracing.js", "dist/main.js"]
