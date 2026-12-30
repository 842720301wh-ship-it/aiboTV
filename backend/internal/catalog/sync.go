package catalog

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"kanjuba/backend/internal/httpx"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"syscall"
	"time"
)

const feedURL = "https://raw.githubusercontent.com/842720301wh-ship-it/pianpian-yuantou/main/providers.json"

var invalid = errors.New("invalid provider feed")

type entry struct {
	ID, Name, API string
	Enabled       *bool
}
type feed struct {
	Version int
	Sources []entry
	Removed []string
}
type snapshot struct {
	urls    map[string]string
	Names   map[string]string
	Version int
}
type registry struct {
	path    string
	current atomic.Pointer[snapshot]
	mu      sync.Mutex
}

func merge(data []byte) (*snapshot, error) {
	var f feed
	if json.Unmarshal(data, &f) != nil || f.Version < 1 || len(f.Sources) == 0 || len(f.Sources) > 500 {
		return nil, invalid
	}
	s := &snapshot{map[string]string{}, map[string]string{}, f.Version}
	for id, api := range sources {
		s.urls[id] = api
		s.Names[id] = id
	}
	seen := map[string]bool{}
	for _, id := range f.Removed {
		if id == "" || seen[id] {
			return nil, invalid
		}
		seen[id] = true
		delete(s.urls, id)
		delete(s.Names, id)
	}
	for _, e := range f.Sources {
		u, err := url.Parse(e.API)
		if err != nil || u.Scheme != "https" || u.Hostname() == "" || u.User != nil || u.Port() != "" || strings.ContainsAny(e.API, "?#") || e.Enabled == nil || seen[e.ID] || strings.TrimSpace(e.ID) == "" || strings.TrimSpace(e.Name) == "" || len(e.ID) > 128 || len(e.Name) > 128 {
			return nil, invalid
		}
		seen[e.ID] = true
		if !*e.Enabled {
			delete(s.urls, e.ID)
			delete(s.Names, e.ID)
			continue
		}
		s.urls[e.ID] = e.API
		s.Names[e.ID] = e.Name
	}
	apis := map[string]bool{}
	for _, api := range s.urls {
		key := strings.TrimRight(api, "/")
		if apis[key] {
			return nil, invalid
		}
		apis[key] = true
	}
	if len(s.urls) == 0 {
		return nil, invalid
	}
	return s, nil
}

func publicOnly(_, address string, _ syscall.RawConn) error {
	a, err := netip.ParseAddrPort(address)
	ip := a.Addr().Unmap()
	if err != nil || !ip.IsGlobalUnicast() || ip.IsPrivate() || netip.MustParsePrefix("100.64.0.0/10").Contains(ip) {
		return invalid
	}
	return nil
}
func New(path string) Handler {
	r := &registry{path: path}
	if data, err := os.ReadFile(path); err == nil {
		if s, err := merge(data); err == nil {
			r.current.Store(s)
		}
	}
	d := net.Dialer{Control: publicOnly}
	return Handler{reg: r, Client: &http.Client{Timeout: 12 * time.Second, Transport: &http.Transport{DialContext: d.DialContext, ForceAttemptHTTP2: true}, CheckRedirect: func(req *http.Request, via []*http.Request) error {
		if req.URL.Scheme != "https" || req.URL.Port() != "" || len(via) > 5 {
			return invalid
		}
		return nil
	}}}
}
func (r *registry) save(data []byte) (*snapshot, error) {
	s, err := merge(data)
	if err != nil {
		return nil, err
	}
	if old := r.current.Load(); old != nil && s.Version < old.Version {
		return nil, invalid
	}
	dir := filepath.Dir(r.path)
	if err = os.MkdirAll(dir, 0700); err != nil {
		return nil, err
	}
	tmp, err := os.CreateTemp(dir, "providers-*")
	if err != nil {
		return nil, err
	}
	defer os.Remove(tmp.Name())
	_, err = tmp.Write(data)
	closeErr := tmp.Close()
	if err != nil {
		return nil, err
	}
	if closeErr != nil {
		return nil, closeErr
	}
	if err = os.Rename(tmp.Name(), r.path); err != nil {
		return nil, err
	}
	r.current.Store(s)
	return s, nil
}
func (h Handler) Sync(w http.ResponseWriter, r *http.Request) {
	if r.Header.Get("X-Kanjuba") != "1" {
		http.Error(w, "forbidden", 403)
		return
	}
	h.reg.mu.Lock()
	defer h.reg.mu.Unlock()
	ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
	defer cancel()
	req, _ := http.NewRequestWithContext(ctx, "GET", feedURL, nil)
	res, err := http.DefaultClient.Do(req)
	if err == nil {
		defer res.Body.Close()
		if res.StatusCode == 200 {
			data, err := io.ReadAll(io.LimitReader(res.Body, 512*1024+1))
			if err == nil && len(data) <= 512*1024 {
				if s, err := h.reg.save(data); err == nil {
					httpx.JSON(w, s)
					return
				}
			}
		}
	}
	http.Error(w, "同步失败", 502)
}
