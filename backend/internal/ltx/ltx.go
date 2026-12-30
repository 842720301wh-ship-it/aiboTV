package ltx

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"

	g "github.com/anacrolix/generics"
	"github.com/anacrolix/torrent"
	"github.com/anacrolix/torrent/metainfo"
	"github.com/anacrolix/torrent/storage"
	"golang.org/x/net/html"
)

const ltx = "LTX模型破解"
const prefix = "/search?q="

func valid(q string) bool { return q == ltx || q == "新模型破解" || q == "新模型无码破解" }

var detail = regexp.MustCompile("^/magnet/[a-zA-Z0-9_-]+$")
var hash = regexp.MustCompile("(?i)magnet:[?]xt=urn:btih:([a-f0-9]{40}|[a-z2-7]{32})(?:&|$)")

func match(q, s string) bool {
	if !valid(q) {
		return false
	}
	if q != ltx {
		return strings.Contains(strings.Join(strings.Fields(s), ""), q)
	}
	return strings.Contains(strings.ToUpper(strings.Join(strings.Fields(s), "")), "489155.COM@[LTX模型破解]")
}
func fetch(ctx context.Context, path string) (*html.Node, error) {
	term := strings.TrimPrefix(path, prefix)
	if !(strings.HasPrefix(path, prefix) && valid(term)) && !detail.MatchString(path) {
		return nil, fmt.Errorf("bad path")
	}
	u, _ := url.Parse("https://cilisousuo.cc" + path)
	u.RawQuery = u.Query().Encode()
	req, _ := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	c := http.Client{Timeout: 18 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, e := c.Do(req)
	if e != nil {
		return nil, e
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return nil, fmt.Errorf("HTTP %d", res.StatusCode)
	}
	return html.Parse(io.LimitReader(res.Body, 4<<20))
}
func attr(n *html.Node, k string) string {
	for _, a := range n.Attr {
		if a.Key == k {
			return a.Val
		}
	}
	return ""
}
func field(n *html.Node, k string) string {
	for d := range n.Descendants() {
		if strings.Contains(" "+attr(d, "class")+" ", " "+k+" ") {
			if k == "link" {
				return attr(d, "href")
			}
			var b strings.Builder
			for t := range d.Descendants() {
				if t.Type == html.TextNode {
					b.WriteString(strings.TrimSpace(t.Data))
				}
			}
			return b.String()
		}
	}
	return ""
}

type result struct{ Title, Size, Path string }

func list(root *html.Node, q string) []result {
	out := []result{}
	seen := map[string]bool{}
	for n := range root.Descendants() {
		if n.Data != "li" {
			continue
		}
		p := field(n, "link")
		if detail.MatchString(p) && !seen[p] && (match(q, field(n, "filename")) || (q != ltx && match(q, field(n, "result-title")))) {
			seen[p] = true
			out = append(out, result{field(n, "result-title"), field(n, "size"), p})
		}
	}
	return out
}
func magnets(root *html.Node) []string {
	var result []string
	seen := map[string]bool{}
	for n := range root.Descendants() {
		v := attr(n, "href")
		if attr(n, "id") == "input-magnet" {
			v = attr(n, "value")
		}
		if m := hash.FindStringSubmatch(v); m != nil {
			id := strings.ToUpper(m[1])
			if !seen[id] {
				seen[id] = true
				result = append(result, "magnet:?xt=urn:btih:"+m[1])
				if len(result) == 4 {
					break
				}
			}
		}
	}
	return result
}

// This cache is discarded on stop. Skip the optional durable flush, which
// can use an already closed Windows mmap handle in the file backend.
type sessionStorage struct{ storage.ClientImplCloser }
type sessionPiece struct{ storage.PieceImpl }

func (s sessionStorage) OpenTorrent(ctx context.Context, info *metainfo.Info, hash metainfo.Hash) (storage.TorrentImpl, error) {
	t, err := s.ClientImplCloser.OpenTorrent(ctx, info, hash)
	if err == nil && t.Piece != nil {
		piece := t.Piece
		t.Piece = func(p metainfo.Piece) storage.PieceImpl { return sessionPiece{piece(p)} }
	}
	return t, err
}

type session struct {
	client     *torrent.Client
	dir, token string
	file       *torrent.File
	timer      *time.Timer
	readers    sync.WaitGroup
}

func (s *session) close() { s.timer.Stop(); s.client.Close(); s.readers.Wait(); os.RemoveAll(s.dir) }
func Register(m *http.ServeMux, base string) {
	registerWithClient(m, base, torrent.NewClient)
}
func registerWithClient(m *http.ServeMux, base string, newClient func(*torrent.ClientConfig) (*torrent.Client, error)) {
	var mu sync.Mutex
	var current *session
	online := onlineLibrary{listed: map[string]string{}}
	m.HandleFunc("GET /api/ltx/cover", online.cover)
	allowed := map[string][]result{}
	stop := func(s *session) {
		mu.Lock()
		if current != s {
			mu.Unlock()
			return
		}
		current = nil
		mu.Unlock()
		s.close()
	}
	handle := func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasPrefix(r.Host, "127.0.0.1:") || r.Header.Get("Sec-Fetch-Site") == "cross-site" {
			w.WriteHeader(403)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		fail := func(msg string) { http.Error(w, msg, 502) }
		key := r.URL.Query().Get("id")
		q := r.URL.Query().Get("q")
		if q == "" {
			q = ltx
		}
		if !valid(q) {
			w.WriteHeader(400)
			return
		}
		if r.Method == "GET" && r.URL.Path == "/api/ltx/stream" {
			mu.Lock()
			s := current
			if s == nil || s.token != key || s.file == nil {
				mu.Unlock()
				w.WriteHeader(404)
				return
			}
			s.readers.Add(1)
			s.timer.Stop()
			rd := s.file.NewReader()
			mu.Unlock()
			defer func() {
				rd.Close()
				s.readers.Done()
				mu.Lock()
				if current == s {
					s.timer.Reset(5 * time.Minute)
				}
				mu.Unlock()
			}()
			rd.SetContext(r.Context())
			rd.SetReadahead(8 << 20)
			w.Header().Set("Content-Type", "video/mp4")
			http.ServeContent(w, r, "video.mp4", time.Time{}, rd)
			return
		}
		if r.Method != "POST" || r.Header.Get("X-LTX") != "1" {
			w.WriteHeader(403)
			return
		}
		switch r.URL.Path {
		case "/api/ltx/directory", "/api/ltx/detail", "/api/ltx/options":
			online.serve(w, r)
		case "/api/ltx/search":
			root, e := fetch(r.Context(), prefix+q)
			if e != nil {
				fail("搜索源连接失败")
				return
			}
			items := list(root, q)
			mu.Lock()
			allowed[q] = items
			mu.Unlock()
			json.NewEncoder(w).Encode(items)
		case "/api/ltx/stop":
			mu.Lock()
			s := current
			mu.Unlock()
			if s != nil && s.token == key {
				stop(s)
			}
		case "/api/ltx/start":
			code := r.URL.Query().Get("code")
			var links []string
			var lookupErr error
			ctx, cancel := context.WithTimeout(r.Context(), 22*time.Second)
			defer cancel()
			if code != "" {
				if !online.known(code) {
					w.WriteHeader(400)
					return
				}
				links, lookupErr = busResource(ctx, code)
			} else {
				mu.Lock()
				ok := false
				for _, a := range allowed[q] {
					if a.Path == key {
						ok = true
					}
				}
				mu.Unlock()
				if !ok {
					w.WriteHeader(400)
					return
				}
				root, e := fetch(ctx, key)
				lookupErr = e
				if e == nil {
					links = magnets(root)
				}
			}
			if lookupErr != nil {
				fail("片源连接失败")
				return
			}
			if r.Context().Err() != nil {
				return
			}
			if len(links) == 0 {
				fail("未找到可用的播放资源")
				return
			}
			if base != "" {
				os.MkdirAll(base, 0700)
			}
			dir, e := os.MkdirTemp(base, "ltx-")
			if e != nil {
				fail("缓存目录不可用")
				return
			}
			cfg := torrent.NewDefaultClientConfig()
			cfg.DataDir = dir
			cfg.ListenPort = 0
			cfg.NoUpload = true
			cfg.NoDefaultPortForwarding = true
			cfg.DisableWebtorrent = true
			cfg.DisableWebseeds = true
			cfg.DefaultStorage = sessionStorage{storage.NewFileOpts(storage.NewFileClientOpts{
				ClientBaseDir:   dir,
				PieceCompletion: storage.NewMapPieceCompletion(),
				UsePartFiles:    g.Some(false),
				TorrentDirMaker: func(base string, _ *metainfo.Info, h metainfo.Hash) string { return filepath.Join(base, h.HexString()) },
				FilePathMaker: func(o storage.FilePathMakerOpts) string {
					return fmt.Sprintf("%x", sha256.Sum256([]byte(strings.Join(o.File.Path, "/"))))
				}})}
			cl, e := newClient(cfg)
			if e != nil {
				os.RemoveAll(dir)
				fail("BT 初始化失败")
				return
			}
			s := &session{client: cl, dir: dir, token: rand.Text()}
			mu.Lock()
			old := current
			current = s
			s.timer = time.AfterFunc(5*time.Minute, func() { stop(s) })
			mu.Unlock()
			if old != nil {
				go old.close()
			}
			ready := false
			defer func() {
				if !ready {
					stop(s)
				}
			}()
			file, msg := firstVideo(r.Context(), cl, links, code, q)
			if file == nil {
				fail(msg)
				return
			}
			mu.Lock()
			if current == s && r.Context().Err() == nil {
				s.file = file
				ready = true
			}
			mu.Unlock()
			if ready {
				fmt.Fprint(w, s.token)
			}
		default:
			w.WriteHeader(404)
		}
	}
	m.HandleFunc("POST /api/ltx/", handle)
	m.HandleFunc("GET /api/ltx/stream", handle)
}

// Race metadata only. Readers request video pieces after selection.
func firstVideo(ctx context.Context, cl *torrent.Client, links []string, code, q string) (*torrent.File, string) {
	candidates := map[*torrent.Torrent]bool{}
	for _, uri := range links {
		// Never accept arbitrary tracker endpoints from the listing.
		for _, tracker := range []string{
			"udp://tracker.opentrackr.org:1337/announce",
			"udp://open.stealth.si:80/announce",
		} {
			uri += "&tr=" + url.QueryEscape(tracker)
		}
		if t, err := cl.AddMagnet(uri); err == nil {
			candidates[t] = true
		}
	}
	if len(candidates) == 0 {
		return nil, "链接不可用"
	}
	ctx, cancel := context.WithTimeout(ctx, 35*time.Second)
	defer cancel()
	results := make(chan *torrent.Torrent, len(candidates))
	for t := range candidates {
		go func() {
			select {
			case <-ctx.Done():
			case <-t.Closed():
				results <- nil
			case <-t.GotInfo():
				results <- t
			}
		}()
	}
	for range len(candidates) {
		select {
		case <-ctx.Done():
			peers, active := 0, 0
			for torrent := range candidates {
				stats := torrent.Stats()
				peers += stats.TotalPeers
				active += stats.ActivePeers
			}
			if peers == 0 {
				return nil, fmt.Sprintf("%d 条资源均未发现节点", len(candidates))
			}
			return nil, fmt.Sprintf("已连接 %d/%d 个节点，未收到可用视频", active, peers)
		case t := <-results:
			if t == nil {
				continue
			}
			var best *torrent.File
			for _, f := range t.Files() {
				path := f.Path()
				matches := code != "" && strings.Contains(strings.ToUpper(path), strings.ToUpper(code)) || code == "" && match(q, path)
				if matches && strings.HasSuffix(strings.ToLower(path), ".mp4") && (best == nil || f.Length() > best.Length()) {
					best = f
				}
			}
			if best != nil {
				// MP4 indexes may be at the end. Keep both ends scheduled across browser range probes.
				first, end := best.BeginPieceIndex(), best.EndPieceIndex()
				if first < end {
					t.DownloadPieces(first, first+1)
					t.DownloadPieces(end-1, end)
				}
				for other := range candidates {
					if other != t {
						other.Drop()
					}
				}
				return best, ""
			}
		}
	}
	return nil, "未找到匹配的 MP4"
}
