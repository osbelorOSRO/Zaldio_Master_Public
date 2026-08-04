package main

import (
	"context"
	"encoding/json"
	"fmt"
	"math/rand/v2"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/rs/zerolog"
	"go.mau.fi/mautrix-meta/pkg/messagix"
	"go.mau.fi/mautrix-meta/pkg/messagix/cookies"
	"go.mau.fi/mautrix-meta/pkg/messagix/socket"
	"go.mau.fi/mautrix-meta/pkg/messagix/table"
	"go.mau.fi/util/exhttp"
)

// cookiePreservingRoundTripper sigue redirects cross-host dentro de *.facebook.com
// preservando el header Cookie, que Go's http.Client elimina por seguridad.
// Esto resuelve el redirect geográfico www.facebook.com → web.facebook.com.
type cookiePreservingRoundTripper struct {
	inner http.RoundTripper
}

// RoundTrip sigue la cadena completa de redirects dentro de *.facebook.com preservando
// el header Cookie. Go's http.Client lo eliminaría en cada salto cross-host.
// Se detiene en /login.php para que checkHTTPRedirect de mautrix detecte sesión inválida.
func (t *cookiePreservingRoundTripper) RoundTrip(req *http.Request) (*http.Response, error) {
	resp, err := t.inner.RoundTrip(req)
	if err != nil {
		return nil, err
	}
	for i := 0; i < 8 && resp.StatusCode >= 300 && resp.StatusCode < 400; i++ {
		loc := resp.Header.Get("Location")
		if loc == "" {
			break
		}
		locURL, parseErr := url.Parse(loc)
		if parseErr != nil || !strings.HasSuffix(locURL.Hostname(), "facebook.com") {
			break
		}
		// Dejar que http.Client maneje /login.php → checkHTTPRedirect detectará ErrTokenInvalidated
		if strings.HasPrefix(locURL.Path, "/login") {
			break
		}
		resp.Body.Close()
		newReq := req.Clone(req.Context())
		newReq.URL = locURL
		newReq.Host = locURL.Host
		req = newReq
		resp, err = t.inner.RoundTrip(req)
		if err != nil {
			return nil, err
		}
	}
	return resp, nil
}

type facebookClient struct {
	sessionKey      string
	cfg             AppConfig
	hub             *hub
	mu              sync.Mutex
	client          *messagix.Client
	myUserID        int64
	myUserName      string
	connected       atomic.Bool
	reconnectCh     chan struct{}
	threadTypes     sync.Map // int64 (ThreadKey) → table.ThreadType
	threadListings  sync.Map // int64 (ThreadKey) → *table.LSInsertXmaAttachment (fichas de anuncio)
}

func newFacebookClient(sessionKey string, cfg AppConfig, h *hub) *facebookClient {
	return &facebookClient{
		sessionKey:  sessionKey,
		cfg:         cfg,
		hub:         h,
		reconnectCh: make(chan struct{}, 1),
	}
}

func (f *facebookClient) IsConnected() bool {
	return f.connected.Load()
}

// startConnectionLoop corre en una goroutine y reinicia la conexión cuando es necesario.
func (f *facebookClient) startConnectionLoop(ctx context.Context) {
	for {
		if ctx.Err() != nil {
			return
		}

		err := f.connectOnce(ctx)
		if err != nil {
			fmt.Printf("[FB] session=%s Setup de conexión fallido: %v\n", f.sessionKey, err)
			select {
			case <-time.After(30 * time.Second):
			case <-ctx.Done():
				return
			}
			continue
		}

		// Esperar señal de reconexión (Event_PermanentError) o cancelación de ctx
		select {
		case <-f.reconnectCh:
			fmt.Println("[FB] Reconexión iniciada por error permanente")
			time.Sleep(10 * time.Second)
		case <-ctx.Done():
			return
		}
	}
}

func (f *facebookClient) connectOnce(ctx context.Context) error {
	fcaCfg, err := fetchFcaSessionByKey(f.cfg, f.sessionKey)
	if err != nil {
		return fmt.Errorf("no se pudo obtener config de NestJS: %w", err)
	}
	if fcaCfg.AppState == nil || *fcaCfg.AppState == "" {
		return fmt.Errorf("app_state no configurado en NestJS")
	}
	if !fcaCfg.Enabled {
		return fmt.Errorf("sesión %q deshabilitada", f.sessionKey)
	}

	cks, err := parseAppState(*fcaCfg.AppState)
	if err != nil {
		return fmt.Errorf("app_state inválido: %w", err)
	}

	// c_user es el UID de Facebook del vendedor
	cUserStr := cks.Get(cookies.FBCookieCUser)
	myUID, _ := strconv.ParseInt(cUserStr, 10, 64)

	logger := zerolog.New(zerolog.NewConsoleWriter(func(w *zerolog.ConsoleWriter) {
		w.TimeFormat = "15:04:05"
	})).With().Timestamp().Str("component", "messagix").Logger()

	cli := messagix.NewClient(cks, logger, &messagix.Config{
		ClientSettings: exhttp.ClientSettings{
			TransportOverride: func(cs exhttp.ClientSettings) http.RoundTripper {
				return &cookiePreservingRoundTripper{inner: cs.Configure(&http.Transport{})}
			},
		},
	})
	cli.SetEventHandler(f.makeEventHandler(ctx))

	fmt.Println("[FB] Cargando página de mensajes (LoadMessagesPage)...")
	userInfo, initTable, err := cli.LoadMessagesPage(ctx)
	if err != nil {
		return fmt.Errorf("LoadMessagesPage falló: %w", err)
	}

	f.mu.Lock()
	f.client = cli
	f.myUserID = myUID
	if userInfo != nil {
		if myUID == 0 {
			f.myUserID = userInfo.GetFBID()
		}
		f.myUserName = userInfo.GetName()
	}
	f.mu.Unlock()

	fmt.Printf("[FB] session=%s Sesión lista uid=%d name=%s\n", f.sessionKey, f.myUserID, f.myUserName)

	// Solo cachear tipos de thread del sync inicial — no forwarding a NestJS.
	// Los mensajes históricos no deben crear hilos; solo los live deben hacerlo.
	if initTable != nil {
		f.updateThreadCache(initTable)
	}

	if err := cli.Connect(ctx); err != nil {
		return fmt.Errorf("Connect falló: %w", err)
	}

	return nil
}

func (f *facebookClient) makeEventHandler(outerCtx context.Context) messagix.EventHandler {
	return func(ctx context.Context, evt any) {
		switch e := evt.(type) {

		case *messagix.Event_Ready:
			f.connected.Store(true)
			fmt.Printf("[FB] session=%s MQTT ready (new_session=%v code=%v)\n", f.sessionKey, e.IsNewSession, e.ConnectionCode)
			go func() {
				f.mu.Lock()
				uid := strconv.FormatInt(f.myUserID, 10)
				name := f.myUserName
				f.mu.Unlock()
				_ = postFcaStatus(f.cfg, StatusReport{
					SessionKey:    f.sessionKey,
					FbUserID:      uid,
					FbUserName:    name,
					MqttConnected: true,
					MqttEvent:     "connected",
				})
			}()

		case *messagix.Event_Reconnected:
			f.connected.Store(true)
			fmt.Println("[FB] MQTT reconectado")

		case *messagix.Event_PublishResponse:
			if e.Table != nil {
				if fields := e.Table.NonNilFields(); len(fields) > 0 {
					fmt.Printf("[FB-MQTT] evento live: upsert=%d insert=%d fields=%v\n",
						len(e.Table.LSUpsertMessage), len(e.Table.LSInsertMessage), fields)
				}
				f.updateThreadCache(e.Table)
				f.broadcastNewMessages(e.Table)
			}

		case *messagix.Event_SocketError:
			fmt.Printf("[FB] Socket error (intentos=%d): %v\n", e.ConnectionAttempts, e.Err)
			if e.ConnectionAttempts > 0 {
				f.connected.Store(false)
			}

		case *messagix.Event_PermanentError:
			f.connected.Store(false)
			fmt.Printf("[FB] session=%s Error permanente — sesión inválida, reiniciando: %v\n", f.sessionKey, e.Err)
			go func() {
				f.mu.Lock()
				uid := strconv.FormatInt(f.myUserID, 10)
				f.mu.Unlock()
				_ = postFcaStatus(f.cfg, StatusReport{
					SessionKey:    f.sessionKey,
					FbUserID:      uid,
					MqttConnected: false,
					MqttEvent:     "disconnected",
				})
			}()
			select {
			case f.reconnectCh <- struct{}{}:
			default:
			}
		}
	}
}

// parseListingTitle extrae el título del anuncio del nombre del thread.
// Facebook nombra los hilos de Marketplace como "NombreComprador · TítuloAnuncio"
// usando el punto medio Unicode U+00B7 (·) con espacios.
func parseListingTitle(threadName string) string {
	const sep = " · "
	idx := strings.Index(threadName, sep)
	if idx == -1 {
		return ""
	}
	return strings.TrimSpace(threadName[idx+len(sep):])
}

// updateThreadCache actualiza el caché de tipos de thread y fichas de anuncio Marketplace.
// Se llama tanto en el sync inicial como en eventos MQTT live.
func (f *facebookClient) updateThreadCache(t *table.LSTable) {
	// Hilos ya existentes (sync histórico): ThreadName y ThreadPictureUrl disponibles
	for _, thread := range t.LSDeleteThenInsertThread {
		f.threadTypes.Store(thread.ThreadKey, thread.ThreadType)
		if title := parseListingTitle(thread.ThreadName); title != "" {
			info := &ListingInfo{Title: title, ImageUrl: thread.ThreadPictureUrl}
			f.threadListings.Store(thread.ThreadKey, info)
		}
	}

	// Hilos nuevos en tiempo real: tipo de thread (LSApplyNewGroupThread)
	for _, thread := range t.LSApplyNewGroupThread {
		f.threadTypes.Store(thread.ThreadKey, thread.ThreadType)
	}

	// Nombre del thread para hilos nuevos (llega junto a LSApplyNewGroupThread)
	for _, nameUpdate := range t.LSSyncUpdateThreadName {
		displayName := nameUpdate.ThreadName
		if displayName == "" {
			displayName = nameUpdate.ThreadName1
		}
		if title := parseListingTitle(displayName); title != "" {
			var info *ListingInfo
			if v, ok := f.threadListings.Load(nameUpdate.ThreadKey); ok {
				info = v.(*ListingInfo)
			} else {
				info = &ListingInfo{}
			}
			info.Title = title
			f.threadListings.Store(nameUpdate.ThreadKey, info)
			fmt.Printf("[FB-LISTING] thread=%d title=%q\n", nameUpdate.ThreadKey, title)
		}
	}

	// Imagen del thread para hilos nuevos (llega junto a LSApplyNewGroupThread)
	for _, imgUpdate := range t.LSSetThreadImageURL {
		if imgUpdate.ImageURL != "" {
			var info *ListingInfo
			if v, ok := f.threadListings.Load(imgUpdate.ThreadKey); ok {
				info = v.(*ListingInfo)
			} else {
				info = &ListingInfo{}
			}
			info.ImageUrl = imgUpdate.ImageURL
			f.threadListings.Store(imgUpdate.ThreadKey, info)
		}
	}
}

// broadcastNewMessages emite los mensajes live al hub WS.
// Itera LSInsertMessage (mensajes nuevos en tiempo real).
// NO itera LSUpsertMessage que corresponde a mensajes del sync histórico.
func (f *facebookClient) broadcastNewMessages(t *table.LSTable) {
	if len(t.LSInsertMessage) == 0 {
		return
	}

	f.mu.Lock()
	myUID := f.myUserID
	f.mu.Unlock()

	for _, msg := range t.LSInsertMessage {
		if msg.SenderId == myUID {
			continue
		}
		if msg.Text == "" {
			continue
		}

		threadKey := msg.ThreadKey
		isMarketplace := false

		if val, ok := f.threadTypes.Load(threadKey); ok {
			if val.(table.ThreadType) == table.MARKETPLACE {
				isMarketplace = true
			}
		}

		incoming := IncomingMessage{
			SessionKey:    f.sessionKey,
			ThreadID:      strconv.FormatInt(threadKey, 10),
			SenderID:      strconv.FormatInt(msg.SenderId, 10),
			Message:       msg.Text,
			IsMarketplace: isMarketplace,
			Timestamp:     msg.TimestampMs,
		}

		// Listing info: extraída del nombre e imagen del thread (cacheado en updateThreadCache)
		if val, ok := f.threadListings.Load(threadKey); ok {
			info := val.(*ListingInfo)
			incoming.ListingTitle = info.Title
			incoming.ListingSubtitle = info.Subtitle
			incoming.ListingUrl = info.Url
			incoming.ListingImageUrl = info.ImageUrl
			incoming.ListingDescription = info.Desc
		}

		data, err := json.Marshal(incoming)
		if err != nil {
			fmt.Printf("[FB] Error serializando mensaje: %v\n", err)
			continue
		}

		f.hub.Broadcast(data)
		fmt.Printf("[FB] session=%s mensaje recibido threadID=%s senderID=%s marketplace=%v listing=%q\n",
			f.sessionKey, incoming.ThreadID, incoming.SenderID, incoming.IsMarketplace, incoming.ListingTitle)
	}
}

// SendMessage envía un texto al thread indicado por su ID de Facebook.
func (f *facebookClient) SendMessage(ctx context.Context, threadIDStr, text string) error {
	f.mu.Lock()
	cli := f.client
	f.mu.Unlock()

	if cli == nil {
		return fmt.Errorf("no conectado")
	}

	threadKey, err := strconv.ParseInt(threadIDStr, 10, 64)
	if err != nil {
		return fmt.Errorf("threadID inválido: %w", err)
	}

	var source table.ThreadSourceType
	if val, ok := f.threadTypes.Load(threadKey); ok {
		if val.(table.ThreadType) == table.MARKETPLACE {
			source = table.MARKETPLACE_SEND_MESSAGE
		}
	}
	if source == 0 {
		source = table.MESSENGER_INBOX_IN_THREAD
	}

	otid := rand.Int64()

	_, err = cli.ExecuteTasks(ctx, &socket.SendMessageTask{
		ThreadId:         threadKey,
		Otid:             otid,
		Source:           source,
		SendType:         table.TEXT,
		Text:             text,
		SyncGroup:        1,
		InitiatingSource: table.FACEBOOK_INBOX,
	})
	if err != nil {
		return fmt.Errorf("ExecuteTasks: %w", err)
	}

	fmt.Printf("[FB] mensaje enviado session=%s threadID=%s len=%d\n", f.sessionKey, threadIDStr, len(text))
	return nil
}
