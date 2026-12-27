package pairing

import (
	"crypto/rand"
	"encoding/json"
	"fmt"
	"math/big"
	"net/http"
	"runtime"
	"sync"
	"time"

	"kanjuba/backend/internal/httpx"
)

type hub struct {
	sync.Mutex
	path          string
	auth          credentials
	server        *http.Server
	pin, code     string
	expires, seen time.Time
	attempts      int
	log           journal
}

func (h *hub) close() {
	if h.server != nil {
		go h.server.Close()
		h.server = nil
	}
	h.code = ""
	h.log = journal{}
	h.seen = time.Time{}
}

type action struct {
	Op, IP, Pin, Code, Token string
	Log                      journal
}

func NewHandler(path, host string) http.Handler {
	h := newHub(path)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != host || r.Header.Get("X-Kanjuba") != "1" {
			w.WriteHeader(http.StatusForbidden)
			return
		}
		h.local(w, r)
	})
}

func (h *hub) local(w http.ResponseWriter, r *http.Request) {
	var a action
	if json.NewDecoder(http.MaxBytesReader(w, r.Body, 3<<20)).Decode(&a) != nil {
		w.WriteHeader(400)
		return
	}
	switch a.Op {
	case "probe", "join", "sync", "leave":
		relay(w, r, a)
		return
	}
	if runtime.GOOS == "android" {
		httpx.JSON(w, map[string]bool{"mobile": true})
		return
	}
	h.Lock()
	defer h.Unlock()
	if a.Op == "stop" {
		if h.auth.Token != "" && h.persist("") != nil {
			w.WriteHeader(500)
			return
		}
		h.close()
	}
	if a.Op == "start" && h.auth.Token == "" {
		if h.listen() != nil {
			w.WriteHeader(503)
			return
		}
		n, e := rand.Int(rand.Reader, big.NewInt(1000000))
		if e != nil {
			w.WriteHeader(500)
			return
		}
		h.code = fmt.Sprintf("%06d", n.Int64())
		h.expires = time.Now().Add(3 * time.Minute)
		h.attempts = 0
		deadline := h.expires
		time.AfterFunc(time.Until(deadline), func() {
			h.Lock()
			defer h.Unlock()
			if h.auth.Token == "" && h.expires == deadline {
				h.close()
			}
		})
	}
	if h.auth.Token != "" {
		if h.listen() != nil {
			w.WriteHeader(503)
			return
		}
		h.merge(a.Log)
	} else if h.server != nil && (time.Now().After(h.expires) || h.attempts >= 5) {
		h.close()
	}
	result := map[string]any{"paired": h.auth.Token != "", "online": time.Since(h.seen) < 20*time.Second, "code": h.code, "expires": h.expires.UnixMilli(), "pin": h.pin, "log": h.log}
	if h.server != nil {
		result["ips"] = addresses()
	}
	httpx.JSON(w, result)
}
