package server

import (
	"net/http/httptest"
	"testing"
	"testing/fstest"
)

func TestRoutes(t *testing.T) {
	static := fstest.MapFS{"index.html": {Data: []byte("kanjuba")}}
	app := New(static, t.TempDir())
	for _, c := range []struct {
		method, path string
		status       int
	}{
		{"GET", "/", 200}, {"GET", "/api/alive", 204}, {"GET", "/api/catalog?src=bad", 400}, {"POST", "/api/pair", 403}, {"POST", "/api/updates", 405},
	} {
		w := httptest.NewRecorder()
		app.Handler.ServeHTTP(w, httptest.NewRequest(c.method, "http://"+Address+c.path, nil))
		if w.Code != c.status {
			t.Fatalf("%s %s: %d", c.method, c.path, w.Code)
		}
	}
}
