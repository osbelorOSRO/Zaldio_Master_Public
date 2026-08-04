# Stage 1: Build contracts
FROM node:26-alpine AS contracts-builder
WORKDIR /build/contracts
COPY contracts/package.json contracts/package-lock.json ./
RUN npm ci
COPY contracts/src ./src
COPY contracts/tsconfig.json ./
COPY contracts/websocket.js ./
RUN npm run build

# Stage 2: Build websocket
# Mirror repo layout so ../../contracts resolves correctly from /build/agora/websocket
FROM node:26-alpine AS builder
WORKDIR /build/contracts
COPY --from=contracts-builder /build/contracts/package.json .
COPY --from=contracts-builder /build/contracts/package-lock.json .
COPY --from=contracts-builder /build/contracts/websocket.js .
COPY --from=contracts-builder /build/contracts/dist ./dist
RUN npm ci --omit=dev

WORKDIR /build/agora/websocket
COPY agora/websocket/package.json agora/websocket/package-lock.json ./
RUN npm ci
COPY agora/websocket/ .
RUN npm run build

# Stage 3: Production
FROM node:26-alpine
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

WORKDIR /build/agora/websocket
COPY agora/websocket/package.json agora/websocket/package-lock.json ./
RUN npm ci --omit=dev

COPY --from=builder /build/agora/websocket/dist ./dist

EXPOSE 5050
USER node
CMD ["node", "dist/index.js"]
