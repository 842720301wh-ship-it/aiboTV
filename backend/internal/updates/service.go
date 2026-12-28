package updates

import (
	"context"
	"net/http"
	"runtime"
	"sync"
	"sync/atomic"
	"time"

	"kanjuba/backend/internal/httpx"
)

type Service struct {
	client   *http.Client
	mu       sync.Mutex
	cached   lookup
	cooldown atomic.Int64
}

func New(client *http.Client) *Service { return &Service{client: client} }
func (s *Service) latest(parent context.Context) lookup {
	ctx, cancel := context.WithTimeout(parent, 8*time.Second)
	defer cancel()
	if runtime.GOOS == "windows" {
		probe, stop := context.WithTimeout(ctx, 3*time.Second)
		got := s.manifest(probe)
		stop()
		if got.Release != nil {
			got.Checked = time.Now().UnixMilli()
			return got
		}
	}
	result := make(chan lookup, 2)
	go func() { result <- s.fromAPI(ctx) }()
	timer := time.NewTimer(650 * time.Millisecond)
	defer timer.Stop()
	pending := 1
	launched := false
	for {
		select {
		case <-ctx.Done():
			return lookup{}
		case got := <-result:
			pending--
			if got.Route != "" {
				got.Checked = time.Now().UnixMilli()
				return got
			}
		case <-timer.C:
		}
		if !launched {
			launched = true
			pending++
			go func() { result <- s.fromWeb(ctx) }()
		}
		if pending == 0 {
			return lookup{}
		}
	}
}

func (s *Service) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	prev := s.cached
	age := time.Since(time.UnixMilli(prev.Checked))
	if age < 5*time.Minute && (r.URL.Query().Get("refresh") != "1" || age < 3*time.Second) {
		httpx.JSON(w, prev)
		return
	}
	got := s.latest(r.Context())
	if got.Route != "" {
		s.cached = got
		httpx.JSON(w, got)
		return
	}
	if prev.Route != "" {
		prev.Stale = true
		httpx.JSON(w, prev)
		return
	}
	http.Error(w, "无法连接 GitHub", 502)
}
