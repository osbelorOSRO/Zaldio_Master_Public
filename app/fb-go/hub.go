package main

import (
	"fmt"

	"github.com/gorilla/websocket"
)

// hub mantiene el conjunto de clientes WebSocket conectados y les distribuye mensajes.
type hub struct {
	clients    map[*wsClient]bool
	broadcast  chan []byte
	register   chan *wsClient
	unregister chan *wsClient
}

type wsClient struct {
	conn *websocket.Conn
	send chan []byte
}

func newHub() *hub {
	return &hub{
		broadcast:  make(chan []byte, 128),
		register:   make(chan *wsClient, 16),
		unregister: make(chan *wsClient, 16),
		clients:    make(map[*wsClient]bool),
	}
}

func (h *hub) run() {
	for {
		select {
		case c := <-h.register:
			h.clients[c] = true
			fmt.Printf("[HUB] Cliente WS conectado, total=%d\n", len(h.clients))

		case c := <-h.unregister:
			if _, ok := h.clients[c]; ok {
				delete(h.clients, c)
				close(c.send)
				fmt.Printf("[HUB] Cliente WS desconectado, total=%d\n", len(h.clients))
			}

		case msg := <-h.broadcast:
			for c := range h.clients {
				select {
				case c.send <- msg:
				default:
					// Cliente lento: desconectar
					delete(h.clients, c)
					close(c.send)
				}
			}
		}
	}
}

// Broadcast envía un mensaje JSON a todos los clientes WS conectados.
// Si el buffer está lleno, descarta el mensaje (no bloquea).
func (h *hub) Broadcast(msg []byte) {
	select {
	case h.broadcast <- msg:
	default:
		fmt.Println("[HUB] Buffer de broadcast lleno, mensaje descartado")
	}
}
