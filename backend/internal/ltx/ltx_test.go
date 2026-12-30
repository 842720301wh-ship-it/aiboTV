package ltx

import (
	"context"
	"golang.org/x/net/html"
	"os"
	"strings"
	"testing"
)

func TestOnlyLTX(t *testing.T) {
	for _, s := range []string{"489155.com@[LTX模型破解]a.mp4", "489155.com@[ LTX模型破解 ]a.mp4"} {
		if !match(ltx, s) {
			t.Fatal(s)
		}
	}
	for _, s := range []string{"[LTX模型破解]a.mp4", "489155.com@[模型破解]a.mp4"} {
		if match(ltx, s) {
			t.Fatal(s)
		}
	}
	n, _ := html.Parse(strings.NewReader(`<li><a class="link" href="/magnet/abc"></a><div class="filename">489155.com@[<b>LTX模型破解</b>]a.mp4</div></li>`))
	if len(list(n, ltx)) != 1 {
		t.Fatal("list")
	}
}
func TestLive(t *testing.T) {
	if os.Getenv("CHECK_LTX") == "" {
		t.Skip()
	}
	n, e := fetch(context.Background(), prefix+ltx)
	if e != nil {
		t.Fatal(e)
	}
	a := list(n, ltx)
	seen := map[string]bool{}
	for _, v := range a {
		seen[v.Path] = true
	}
	t.Log(len(a), len(seen))
	if len(a) == 0 {
		t.Fatal("empty")
	}
	d, e := fetch(context.Background(), a[0].Path)
	if e != nil || len(magnets(d)) == 0 {
		t.Fatal("detail", e)
	}
}

func TestKeywords(t *testing.T) {
	for _, q := range []string{"新模型破解", "新模型无码破解"} {
		if !match(q, "["+q+"]a.mp4") || match(q, "无码破解") || match(ltx, q) {
			t.Fatal(q)
		}
	}
	if valid("破解") || match("新模型破解", "新模型无码破解") {
		t.Fatal("unexpected keyword")
	}
}
func TestLiveTerms(t *testing.T) {
	if os.Getenv("CHECK_LTX") == "" {
		t.Skip()
	}
	for _, q := range []string{"新模型破解", "新模型无码破解"} {
		n, e := fetch(context.Background(), prefix+q)
		if e != nil {
			t.Error(e)
			continue
		}
		t.Log(q, len(list(n, q)))
	}
}
