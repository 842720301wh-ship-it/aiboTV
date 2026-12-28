package updates

import (
	"context"
	"io"
	"net/http"
	"strings"
	"testing"
)

func TestManifest(t *testing.T) {
	for _, hash := range []string{strings.Repeat("a", 64), "bad"} {
		s := New(&http.Client{Transport: transport(func(req *http.Request) (*http.Response, error) {
			if req.URL.String() != releases+"/latest/download/latest.json" {
				t.Fatal(req.URL)
			}
			raw := `{"tag_name":"v2.0.0","assets":[{"name":"aiboTV-2.0.0-full.zip","browser_download_url":"` + releases + `/download/v2.0.0/aiboTV-2.0.0-full.zip","size":42,"digest":"sha256:` + hash + `"}]}`
			return &http.Response{Request: req, StatusCode: 200, Body: io.NopCloser(strings.NewReader(raw))}, nil
		})})
		if (s.manifest(context.Background()).Release != nil) != (len(hash) == 64) {
			t.Fatal(hash)
		}
	}
}
