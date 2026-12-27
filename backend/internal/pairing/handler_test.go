package pairing

import (
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestPairing(t *testing.T) {
	h := newHub(filepath.Join(t.TempDir(), "pair.json"))
	h.code = "012345"
	h.expires = time.Now().Add(time.Minute)
	send := func(route, body string) int {
		req := httptest.NewRequest("POST", route, strings.NewReader(body))
		req.RemoteAddr = "192.168.1.6:8000"
		w := httptest.NewRecorder()
		h.receive(w, req)
		t.Log(route, w.Code)
		return w.Code
	}
	if send("/join", `{"code":"543210"}`) != http.StatusForbidden || send("/join", `{"code":"012345"}`) != 200 || send("/join", `{"code":"012345"}`) != 403 {
		t.Fatal("pairing code")
	}
	if send("/sync", `{"token":""}`) != 403 || send("/sync", `{"token":"`+h.auth.Token+`"}`) != 200 {
		t.Fatal("pairing session")
	}
	if newHub(h.path).auth.Token != h.auth.Token {
		t.Fatal("session lost")
	}
	if send("/leave", `{"token":"`+h.auth.Token+`"}`) != 200 || newHub(h.path).auth.Token != "" {
		t.Fatal("disconnect")
	}
}
func TestMerge(t *testing.T) {
	h := newHub("")
	h.merge(journal{"r:1": {At: 1, Value: []byte(`{"time":5}`)}})
	h.merge(journal{"r:1": {At: 3}})
	h.merge(journal{"r:1": {At: 2, Value: []byte(`{"time":6}`)}})
	if h.log["r:1"].Value != nil {
		t.Fatal("stale record restored")
	}
}
