package catalog

import (
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestProviderCache(t *testing.T) {
	path := filepath.Join(t.TempDir(), "providers.json")
	h := New(path)
	data := []byte(`{"version":2,"sources":[{"id":"金鹰","name":"改名","api":"https://example.org/api","enabled":true},{"id":"new","name":"新增","api":"https://example.org/new","enabled":true}],"removed":["红牛"]}`)
	if _, err := h.reg.save(data); err != nil {
		t.Fatal(err)
	}
	for _, bad := range []string{"{", `{"version":3,"sources":[]}`, `{"version":1,"sources":[{"id":"x","name":"x","api":"https://example.org","enabled":true}]}`} {
		if _, err := h.reg.save([]byte(bad)); err == nil {
			t.Fatal(bad)
		}
	}
	s := New(path).reg.current.Load()
	if s == nil || s.Names["金鹰"] != "改名" || s.urls["红牛"] != "" || s.urls["new"] == "" || s.urls["如意"] != sources["如意"] {
		t.Fatal(s)
	}
	if err := os.WriteFile(path, []byte("{"), 0600); err != nil {
		t.Fatal(err)
	}
	w := httptest.NewRecorder()
	New(path).ServeHTTP(w, httptest.NewRequest("GET", "/?providers=1&meta=1", nil))
	if w.Code != 200 || w.Body.Len() < 50 {
		t.Fatal(w.Body)
	}
}
func TestRepositoryFeed(t *testing.T) {
	data, err := os.ReadFile("../../../pianpian-yuantou/providers.json")
	if os.IsNotExist(err) {
		t.Skip("optional feed")
	}
	if err != nil {
		t.Fatal(err)
	}
	if _, err = merge(data); err != nil {
		t.Fatal(err)
	}
}
