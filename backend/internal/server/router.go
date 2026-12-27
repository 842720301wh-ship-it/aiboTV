package server

import (
	"io/fs"
	"net/http"
	"path/filepath"
	"sync/atomic"
	"time"

	"kanjuba/backend/internal/catalog"
	"kanjuba/backend/internal/pairing"
	"kanjuba/backend/internal/updates"
)

const Address = "127.0.0.1:17628"

func New(static fs.FS, configDir string) *http.Server {
	client := &http.Client{Timeout: 12 * time.Second}
	mux := http.NewServeMux()
	mux.Handle("GET /api/catalog", catalog.Handler{Client: client})
	updater := updates.New(client)
	mux.Handle("GET /api/updates", updater)
	mux.Handle("POST /api/updates/install", updater.Install(Address))
	mux.HandleFunc("GET /api/version", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Write([]byte(updates.Version))
	})
	mux.Handle("POST /api/pair", pairing.NewHandler(filepath.Join(configDir, "Kanjuba", "pair.json"), Address))
	mux.HandleFunc("GET /api/alive", func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(http.StatusNoContent) })
	mux.Handle("GET /", http.FileServerFS(static))
	return &http.Server{Addr: Address, Handler: mux, ReadHeaderTimeout: 5 * time.Second}
}

func StopWhenIdle(s *http.Server, idle time.Duration) {
	var last atomic.Int64
	last.Store(time.Now().Unix())
	handler := s.Handler
	s.Handler = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/alive" {
			last.Store(time.Now().Unix())
		}
		handler.ServeHTTP(w, r)
	})
	go func() {
		ticker := time.NewTicker(time.Minute)
		defer ticker.Stop()
		for range ticker.C {
			if time.Since(time.Unix(last.Load(), 0)) > idle {
				s.Close()
				return
			}
		}
	}()
}
