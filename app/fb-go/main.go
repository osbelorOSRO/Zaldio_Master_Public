package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/gorilla/websocket"
)

var wsUpgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 4096,
	CheckOrigin:     func(_ *http.Request) bool { return true },
}

func main() {
	cfg := loadConfig()

	h := newHub()
	go h.run()

	sm := newSessionManager()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	mux := http.NewServeMux()

	mux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"ok":       true,
			"sessions": sm.HealthSnapshot(),
		})
	})

	mux.HandleFunc("POST /send", func(w http.ResponseWriter, r *http.Request) {
		token := r.Header.Get("x-internal-token")
		if token != cfg.InternalToken {
			http.Error(w, `{"error":"token inválido"}`, http.StatusForbidden)
			return
		}

		var req SendRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil ||
			req.SessionKey == "" || req.ThreadID == "" || req.Message == "" {
			http.Error(w, `{"error":"sessionKey, threadID y message son requeridos"}`, http.StatusBadRequest)
			return
		}

		client, ok := sm.Get(req.SessionKey)
		if !ok {
			http.Error(w, `{"error":"sesión FCA desconocida"}`, http.StatusNotFound)
			return
		}
		if !client.IsConnected() {
			http.Error(w, `{"error":"sesión FCA no conectada"}`, http.StatusServiceUnavailable)
			return
		}

		ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
		defer cancel()

		if err := client.SendMessage(ctx, req.ThreadID, req.Message); err != nil {
			fmt.Printf("[HTTP] session=%s Error enviando mensaje: %v\n", req.SessionKey, err)
			http.Error(w, `{"error":"no se pudo enviar el mensaje"}`, http.StatusInternalServerError)
			return
		}

		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"ok":true}`))
	})

	mux.HandleFunc("GET /listen", func(w http.ResponseWriter, r *http.Request) {
		conn, err := wsUpgrader.Upgrade(w, r, nil)
		if err != nil {
			fmt.Printf("[WS] Upgrade fallido: %v\n", err)
			return
		}

		client := &wsClient{conn: conn, send: make(chan []byte, 64)}
		h.register <- client

		defer func() {
			h.unregister <- client
			conn.Close()
		}()

		// Bomba de escritura: envía mensajes y pings cada 30s para mantener la conexión viva.
		// Node ws responde automáticamente con pong; el pong handler renueva el read deadline.
		go func() {
			ticker := time.NewTicker(30 * time.Second)
			defer ticker.Stop()
			for {
				select {
				case msg, ok := <-client.send:
					if !ok {
						conn.SetWriteDeadline(time.Now().Add(5 * time.Second))
						_ = conn.WriteMessage(websocket.CloseMessage,
							websocket.FormatCloseMessage(websocket.CloseNormalClosure, ""))
						return
					}
					conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
					if err := conn.WriteMessage(websocket.TextMessage, msg); err != nil {
						conn.Close()
						return
					}
				case <-ticker.C:
					conn.SetWriteDeadline(time.Now().Add(10 * time.Second))
					if err := conn.WriteMessage(websocket.PingMessage, nil); err != nil {
						conn.Close()
						return
					}
				}
			}
		}()

		// Bomba de lectura: mantiene la conexión viva y detecta desconexión
		conn.SetReadLimit(512)
		conn.SetReadDeadline(time.Now().Add(60 * time.Second))
		conn.SetPongHandler(func(_ string) error {
			conn.SetReadDeadline(time.Now().Add(60 * time.Second))
			return nil
		})
		for {
			if _, _, err := conn.ReadMessage(); err != nil {
				return
			}
		}
	})

	srv := &http.Server{
		Addr:    ":" + cfg.Port,
		Handler: mux,
	}

	go func() {
		fmt.Printf("[SERVER] fb-go escuchando en :%s\n", cfg.Port)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			fmt.Fprintf(os.Stderr, "[SERVER] Error fatal: %v\n", err)
			os.Exit(1)
		}
	}()

	// Bootstrap de sesiones en background: no debe bloquear el arranque del
	// servidor HTTP (/health, /send, /listen deben responder aunque NestJS
	// todavía esté levantando o no haya ninguna sesión habilitada todavía).
	go bootstrapSessions(ctx, cfg, h, sm)

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGTERM, syscall.SIGINT)
	<-quit

	fmt.Println("[SERVER] Apagando...")
	cancel()
	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer shutdownCancel()
	_ = srv.Shutdown(shutdownCtx)
}
