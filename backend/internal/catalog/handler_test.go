package catalog

import (
	"net/http/httptest"
	"testing"
)

func TestLines(t *testing.T) {
	lines := parseLines("网页$https://a.example/page$$$第一集$https://a.example/a.m3u8?token=x#第二集$https://a.example/b.mp4$$$https://a.example/film.webm")
	if len(lines) != 2 || len(lines[0]) != 2 || lines[0][1].Name != "第二集" || lines[1][0].Name != "正片" {
		t.Fatal(lines)
	}
}
func TestInvalid(t *testing.T) {
	for _, q := range []string{"src=x", "src=金鹰&ids=test", "src=红牛&pg=-1"} {
		w := httptest.NewRecorder()
		Handler{}.ServeHTTP(w, httptest.NewRequest("GET", "/api/catalog?"+q, nil))
		if w.Code != 400 {
			t.Fatal(q, w.Code)
		}
	}
}
