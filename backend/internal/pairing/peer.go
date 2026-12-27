package pairing

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"encoding/json"
	"net"
	"net/http"
	"time"

	"kanjuba/backend/internal/httpx"
)

func (h *hub) receive(w http.ResponseWriter, r *http.Request) {
	ip, _, _ := net.SplitHostPort(r.RemoteAddr)
	if !lan(ip) || r.Method != "POST" {
		http.NotFound(w, r)
		return
	}
	var body struct {
		Code, Token string
		Log         journal
	}
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 3<<20)).Decode(&body) != nil {
		w.WriteHeader(400)
		return
	}
	h.Lock()
	defer h.Unlock()
	if r.URL.Path == "/join" && h.code != "" && time.Now().Before(h.expires) && h.attempts < 5 && h.auth.Token == "" {
		h.attempts++
		if subtle.ConstantTimeCompare([]byte(body.Code), []byte(h.code)) == 1 {
			token := rand.Text()
			if h.persist(token) != nil {
				w.WriteHeader(500)
				return
			}
			h.code = ""
			h.seen = time.Now()
			httpx.JSON(w, map[string]string{"token": token})
			return
		}
	}
	if h.auth.Token == "" || subtle.ConstantTimeCompare([]byte(body.Token), []byte(h.auth.Token)) != 1 {
		w.WriteHeader(403)
		return
	}
	switch r.URL.Path {
	case "/sync":
		h.seen = time.Now()
		httpx.JSON(w, h.merge(body.Log))
	case "/leave":
		if h.persist("") != nil {
			w.WriteHeader(500)
			return
		}
		httpx.JSON(w, true)
		srv := h.server
		h.server = nil
		h.close()
		if srv != nil {
			go srv.Shutdown(context.Background())
		}
	default:
		w.WriteHeader(404)
	}
}
