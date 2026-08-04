package main

import (
	"encoding/json"
	"fmt"

	"go.mau.fi/mautrix-meta/pkg/messagix/cookies"
	"go.mau.fi/mautrix-meta/pkg/messagix/types"
)

type fcaCookieEntry struct {
	Key   string `json:"key"`  // fca-unofficial format
	Name  string `json:"name"` // Chrome Cookie-Editor / browser extension format
	Value string `json:"value"`
}

func (e fcaCookieEntry) cookieName() string {
	if e.Key != "" {
		return e.Key
	}
	return e.Name
}

// parseAppState convierte el JSON app_state al struct Cookies de mautrix.
// Soporta dos formatos: fca-unofficial ({key, value}) y Chrome Cookie-Editor ({name, value}).
// mautrix espera xs, c_user y datr como mínimo.
func parseAppState(appStateJSON string) (*cookies.Cookies, error) {
	var entries []fcaCookieEntry
	if err := json.Unmarshal([]byte(appStateJSON), &entries); err != nil {
		return nil, fmt.Errorf("app_state JSON inválido: %w", err)
	}

	vals := make(map[cookies.MetaCookieName]string, len(entries))
	for _, e := range entries {
		vals[cookies.MetaCookieName(e.cookieName())] = e.Value
	}

	if vals[cookies.FBCookieXS] == "" {
		return nil, fmt.Errorf("app_state no contiene la cookie 'xs' (requerida)")
	}
	if vals[cookies.FBCookieCUser] == "" {
		return nil, fmt.Errorf("app_state no contiene la cookie 'c_user' (requerida)")
	}
	if vals[cookies.MetaCookieDatr] == "" {
		return nil, fmt.Errorf("app_state no contiene la cookie 'datr' (requerida)")
	}

	// Facebook platform = www.facebook.com/messages (cookies de sesión de facebook.com).
	// Usar types.Messenger solo si las cookies vienen específicamente de messenger.com.
	c := &cookies.Cookies{Platform: types.Facebook}
	c.UpdateValues(vals)
	return c, nil
}
