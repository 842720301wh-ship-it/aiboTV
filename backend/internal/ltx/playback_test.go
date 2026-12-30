package ltx

import (
	"fmt"
	"github.com/anacrolix/torrent"
	"github.com/anacrolix/torrent/bencode"
	"github.com/anacrolix/torrent/metainfo"
	"github.com/anacrolix/torrent/storage"
	"golang.org/x/time/rate"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
)

type fixtureTransport string

func (hash fixtureTransport) RoundTrip(r *http.Request) (*http.Response, error) {
	body := "<div class='item'><img title='Test'><date>TEST-001</date></div>"
	if r.URL.Path == "/TEST-001" {
		body = "<script>var gid = 1; var uc = 0;</script>"
	}
	if strings.HasPrefix(r.URL.Path, "/ajax/") {
		body = fmt.Sprintf("<a href='magnet:?xt=urn:btih:%s'></a><a href='magnet:?xt=urn:btih:%s'></a>", strings.Repeat("a", 40), hash)
	}
	return &http.Response{Request: r, StatusCode: 200, Body: io.NopCloser(strings.NewReader(body)), Header: make(http.Header)}, nil
}

func TestLoopbackPlayback(t *testing.T) {
	if os.Getenv("TEST_PLAYBACK") == "" {
		t.Skip()
	}
	root, _ := filepath.Abs("../../..")
	dir := t.TempDir()
	clip := filepath.Join(dir, "TEST-001.mp4")
	run := exec.Command("node", "tests/flight-clip.mjs", clip)
	run.Dir = root
	if out, err := run.CombinedOutput(); err != nil {
		t.Fatal(err, string(out))
	}
	var info metainfo.Info
	info.PieceLength = 128 << 10
	if err := info.BuildFromFilePath(clip); err != nil {
		t.Fatal(err)
	}
	data, err := bencode.Marshal(info)
	if err != nil {
		t.Fatal(err)
	}
	mi := metainfo.MetaInfo{InfoBytes: data}
	isolate := func(c *torrent.ClientConfig) {
		c.SetListenAddr("127.0.0.1:0")
		c.DisableIPv6 = true
		c.NoDHT = true
		c.DisableTrackers = true
		c.NoDefaultPortForwarding = true
		c.DisableUTP = true
	}
	cfg := torrent.NewDefaultClientConfig()
	isolate(cfg)
	cfg.Seed = true
	cfg.MaxAllocPeerRequestDataPerConn = 16 << 20
	cfg.UploadRateLimiter = rate.NewLimiter(1600000, 2<<20)
	cfg.DataDir = dir
	cfg.DefaultStorage = storage.NewFileOpts(storage.NewFileClientOpts{ClientBaseDir: dir, PieceCompletion: storage.NewMapPieceCompletion()})
	seed, err := torrent.NewClient(cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer seed.Close()
	source, err := seed.AddTorrent(&mi)
	if err != nil {
		t.Fatal(err)
	}
	original := busClient
	defer func() { busClient = original }()
	busClient = &http.Client{Transport: fixtureTransport(source.InfoHash().HexString())}
	mux := http.NewServeMux()
	var current atomic.Pointer[torrent.Torrent]
	mux.HandleFunc("GET /test/progress", func(w http.ResponseWriter, r *http.Request) {
		dest := current.Load()
		if dest == nil {
			http.Error(w, "not ready", 409)
			return
		}
		fmt.Fprintf(w, "[%d,%d]", dest.BytesCompleted(), source.Length())
	})
	cache := t.TempDir()
	registerWithClient(mux, cache, func(c *torrent.ClientConfig) (*torrent.Client, error) {
		isolate(c)
		cl, err := torrent.NewClient(c)
		if err != nil {
			return nil, err
		}
		dest, _ := cl.AddTorrentInfoHash(source.InfoHash())
		current.Store(dest)
		dest.AddClientPeer(seed)
		return cl, nil
	})
	mux.Handle("/", http.FileServer(http.Dir(filepath.Join(root, "backend/internal/webui/dist"))))
	srv := httptest.NewServer(mux)
	defer srv.Close()
	cmd := exec.Command("node", "tests/flight-loopback.mjs", srv.URL)
	cmd.Dir = root
	out, err := cmd.CombinedOutput()
	t.Log(string(out))
	if err != nil {
		t.Fatal(err)
	}
	if files, err := os.ReadDir(cache); err != nil || len(files) != 0 {
		t.Fatalf("cache cleanup: %v %v", files, err)
	}
}
