package main

// IncomingMessage es el payload que fb-go emite por WebSocket /listen
// cuando llega un mensaje nuevo de Facebook.
type IncomingMessage struct {
	SessionKey         string `json:"sessionKey"`
	ThreadID           string `json:"threadID"`
	SenderID           string `json:"senderID"`
	Message            string `json:"message"`
	IsMarketplace      bool   `json:"isMarketplace"`
	ListingID          string `json:"listingID,omitempty"`
	ListingTitle       string `json:"listingTitle,omitempty"`
	ListingSubtitle    string `json:"listingSubtitle,omitempty"`
	ListingUrl         string `json:"listingUrl,omitempty"`
	ListingImageUrl    string `json:"listingImageUrl,omitempty"`
	ListingDescription string `json:"listingDescription,omitempty"`
	Timestamp          int64  `json:"timestamp"`
}

// ListingInfo almacena la información de una publicación de Marketplace
// extraída de los metadatos del thread (nombre + imagen) o de XMA attachments.
type ListingInfo struct {
	Title    string
	Subtitle string
	ImageUrl string
	Url      string
	Desc     string
}

// SendRequest es el body esperado por POST /send.
type SendRequest struct {
	SessionKey string `json:"sessionKey"`
	ThreadID   string `json:"threadID"`
	Message    string `json:"message"`
}

// FcaSessionConfig es un elemento de la respuesta de NestJS
// GET /internal/fca/sessions — una entrada por sesión de Facebook habilitada.
type FcaSessionConfig struct {
	SessionKey  string  `json:"sessionKey"`
	DisplayName *string `json:"displayName"`
	Enabled     bool    `json:"enabled"`
	AppState    *string `json:"appState"`
}

// StatusReport es el payload de POST /internal/fca/status hacia NestJS.
type StatusReport struct {
	SessionKey    string `json:"sessionKey"`
	FbUserID      string `json:"fb_user_id"`
	FbUserName    string `json:"fb_user_name"`
	MqttConnected bool   `json:"mqtt_connected"`
	MqttEvent     string `json:"mqtt_event"`
}
