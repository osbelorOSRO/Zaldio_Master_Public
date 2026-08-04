package main

import (
	"context"
	"fmt"
	"sync"
	"time"
)

// sessionManager mantiene un facebookClient por cada sesión de Facebook
// habilitada. Equivalente en Go al SessionManager (Map<string, ManagedSession>)
// que ya usa wa-backend para soportar varios números de WhatsApp en paralelo.
type sessionManager struct {
	mu      sync.RWMutex
	clients map[string]*facebookClient
}

func newSessionManager() *sessionManager {
	return &sessionManager{clients: make(map[string]*facebookClient)}
}

func (sm *sessionManager) Set(sessionKey string, client *facebookClient) {
	sm.mu.Lock()
	defer sm.mu.Unlock()
	sm.clients[sessionKey] = client
}

func (sm *sessionManager) Get(sessionKey string) (*facebookClient, bool) {
	sm.mu.RLock()
	defer sm.mu.RUnlock()
	c, ok := sm.clients[sessionKey]
	return c, ok
}

// All devuelve una copia del snapshot actual de sesiones (seguro de iterar).
func (sm *sessionManager) All() map[string]*facebookClient {
	sm.mu.RLock()
	defer sm.mu.RUnlock()
	snapshot := make(map[string]*facebookClient, len(sm.clients))
	for k, v := range sm.clients {
		snapshot[k] = v
	}
	return snapshot
}

// HealthSnapshot devuelve el estado de conexión de cada sesión, para /health.
func (sm *sessionManager) HealthSnapshot() map[string]bool {
	snapshot := sm.All()
	result := make(map[string]bool, len(snapshot))
	for k, c := range snapshot {
		result[k] = c.IsConnected()
	}
	return result
}

func (sm *sessionManager) AnyConnected() bool {
	for _, connected := range sm.HealthSnapshot() {
		if connected {
			return true
		}
	}
	return false
}

// bootstrapSessions pide a NestJS la lista de sesiones habilitadas y arranca
// un facebookClient por cada una. Corre en su propia goroutine para no
// bloquear el arranque del servidor HTTP: si NestJS todavía no responde
// (arranque en frío del stack), /health, /send y /listen ya deben estar
// disponibles igual, y este bootstrap reintenta indefinidamente hasta lograrlo.
func bootstrapSessions(ctx context.Context, cfg AppConfig, h *hub, sm *sessionManager) {
	attempt := 0
	for {
		attempt++
		sessions, err := fetchFcaSessions(cfg)
		if err != nil {
			delay := min(2000*pow2ms(attempt-1), 30000)
			fmt.Printf("[SERVER] Fetch de sesiones fallido (intento %d), retry en %ds: %v\n",
				attempt, delay/1000, err)
			select {
			case <-time.After(time.Duration(delay) * time.Millisecond):
				continue
			case <-ctx.Done():
				return
			}
		}

		enabledCount := 0
		for _, s := range sessions {
			if !s.Enabled {
				continue
			}
			enabledCount++
			client := newFacebookClient(s.SessionKey, cfg, h)
			sm.Set(s.SessionKey, client)
			go client.startConnectionLoop(ctx)
		}
		fmt.Printf("[SERVER] %d sesión(es) FCA habilitada(s) de %d configurada(s)\n", enabledCount, len(sessions))
		return
	}
}
