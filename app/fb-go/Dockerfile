FROM golang:1.26-bookworm AS builder

WORKDIR /app

# gcc disponible en bookworm (necesario por dependencias CGO de whatsmeow)
COPY go.mod go.sum* ./

# -mod=mod permite generar go.sum en el primer build
ENV GOFLAGS="-mod=mod"
RUN go mod download

COPY *.go ./
RUN CGO_ENABLED=1 go build -trimpath -ldflags="-s -w" -o fb-go .

# Runtime mínimo con libc para CGO
FROM debian:bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && rm -rf /var/lib/apt/lists/*
RUN groupadd -r appuser && useradd -r -g appuser -d /home/appuser -m appuser

COPY --from=builder /app/fb-go /usr/local/bin/fb-go

ENV PORT=3100
EXPOSE 3100

USER appuser
ENTRYPOINT ["/usr/local/bin/fb-go"]
