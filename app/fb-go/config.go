package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"time"
)

type AppConfig struct {
	Port          string
	NestjsURL     string
	InternalToken string
}

func loadConfig() AppConfig {
	port := os.Getenv("PORT")
	if port == "" {
		port = "3100"
	}
	nestjsURL := os.Getenv("NESTJS_INTERNAL_URL")
	if nestjsURL == "" {
		nestjsURL = "http://backend:4001"
	}
	token := os.Getenv("FCA_INTERNAL_TOKEN")
	if token == "" {
		fmt.Fprintln(os.Stderr, "[CONFIG] FCA_INTERNAL_TOKEN no está definido")
		os.Exit(1)
	}
	return AppConfig{Port: port, NestjsURL: nestjsURL, InternalToken: token}
}

var nestjsClient = &http.Client{Timeout: 10 * time.Second}

// fetchFcaSessions pide a NestJS la lista de sesiones FCA habilitadas.
// Cada elemento arranca su propio facebookClient — una conexión MQTT independiente.
func fetchFcaSessions(cfg AppConfig) ([]FcaSessionConfig, error) {
	req, err := http.NewRequest("GET", cfg.NestjsURL+"/internal/fca/sessions", nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("x-internal-token", cfg.InternalToken)
	resp, err := nestjsClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("NestJS respondió %d en /internal/fca/sessions", resp.StatusCode)
	}
	var result []FcaSessionConfig
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return nil, fmt.Errorf("decode sessions: %w", err)
	}
	return result, nil
}

func fetchFcaSessionsWithRetry(cfg AppConfig, maxAttempts int) ([]FcaSessionConfig, error) {
	var lastErr error
	for attempt := 1; attempt <= maxAttempts; attempt++ {
		result, err := fetchFcaSessions(cfg)
		if err == nil {
			return result, nil
		}
		lastErr = err
		delay := min(2000*pow2ms(attempt-1), 30000)
		fmt.Printf("[CONFIG] Fetch de sesiones fallido (intento %d/%d), retry en %ds: %v\n",
			attempt, maxAttempts, delay/1000, err)
		time.Sleep(time.Duration(delay) * time.Millisecond)
	}
	return nil, fmt.Errorf("sessions fetch agotado tras %d intentos: %w", maxAttempts, lastErr)
}

// fetchFcaSessionByKey vuelve a pedir la lista completa y busca la sesión propia.
// Se usa en cada intento de (re)conexión para tomar el app_state más reciente
// guardado en el panel, sin necesitar un endpoint por sesión individual.
func fetchFcaSessionByKey(cfg AppConfig, sessionKey string) (*FcaSessionConfig, error) {
	sessions, err := fetchFcaSessionsWithRetry(cfg, 8)
	if err != nil {
		return nil, err
	}
	for _, s := range sessions {
		if s.SessionKey == sessionKey {
			return &s, nil
		}
	}
	return nil, fmt.Errorf("sesión %q ya no está habilitada", sessionKey)
}

func postFcaStatus(cfg AppConfig, report StatusReport) error {
	body, _ := json.Marshal(report)
	req, err := http.NewRequest("POST", cfg.NestjsURL+"/internal/fca/status", bytes.NewReader(body))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("x-internal-token", cfg.InternalToken)
	resp, err := nestjsClient.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	return nil
}

func pow2ms(n int) int {
	v := 1
	for i := 0; i < n; i++ {
		v *= 2
	}
	return v
}
