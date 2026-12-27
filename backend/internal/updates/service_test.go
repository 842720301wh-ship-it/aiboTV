package updates

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
)

type transport func(*http.Request) (*http.Response, error)

func (f transport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
func TestRoutesAndCache(t *testing.T) {
	for _, limited := range []bool{false, true} {
		var hits atomic.Int32
		client := &http.Client{Transport: transport(func(req *http.Request) (*http.Response, error) {
			code := 200
			body := ""
			switch req.URL.String() {
			case releaseAPI:
				hits.Add(1)
				if limited {
					code = 403
				} else {
					body = `{"tag_name":"v1.2.3","assets":[]}`
				}
			case releases + "/latest":
				req = req.Clone(req.Context())
				req.URL.Path = project + "/tag/v1.2.3"
			case releases + ".atom":
				body = `<feed><id>` + releases + `</id></feed>`
			case releases + "/expanded_assets/v1.2.3":
				body = `<a href="` + project + `/download/v1.2.3/app.apk"></a>`
			default:
				code = 404
			}
			return &http.Response{Request: req, StatusCode: code, Body: io.NopCloser(strings.NewReader(body))}, nil
		})}
		s := New(client)
		for i := 0; i < 2; i++ {
			w := httptest.NewRecorder()
			s.ServeHTTP(w, httptest.NewRequest("GET", "/api/updates", nil))
			var result lookup
			if json.Unmarshal(w.Body.Bytes(), &result) != nil || result.Release == nil || result.Release.Tag != "v1.2.3" {
				t.Fatal(w.Body.String())
			}
			if limited && (result.Route != "GitHub Releases" || len(result.Release.Assets) != 1) {
				t.Fatal("fallback")
			}
		}
		if hits.Load() != 1 {
			t.Fatal("cache miss")
		}
	}
}
