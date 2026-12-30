package ltx

import (
	"context"
	"golang.org/x/net/html"
	"os"
	"strings"
	"testing"
)

func TestBrowseOnline(t *testing.T) {
	if os.Getenv("CHECK_BROWSE") == "" {
		t.Skip()
	}
	for _, section := range []string{"有码", "无码"} {
		page, e := busListing(context.Background(), section, 1, "")
		if e != nil {
			t.Error(e)
			continue
		}
		f := page.Items[0]
		t.Log(section, len(page.Items), page.More, f.Image != "")
		doc, e := busGet(context.Background(), "/"+f.Code, f.Code)
		if e != nil {
			t.Error(e)
			continue
		}
		t.Log("metadata fields", len(properties(doc)))
		for _, tag := range properties(doc) {
			if tag.Kind != "genre" {
				continue
			}
			filtered, err := busListing(context.Background(), section, 1, tag.Kind+"/"+tag.ID)
			if err != nil || len(filtered.Items) == 0 {
				t.Error("genre filter", err)
			}
			t.Log("filtered page", len(filtered.Items))
			break
		}
		if f.Image == "" || !page.More || len(properties(doc)) == 0 {
			t.Error("incomplete page")
		}
		next, e := busListing(context.Background(), section, 2, "")
		if e != nil || len(next.Items) == 0 || next.Items[0].Code == f.Code {
			t.Error("pagination", e)
		}
		uri, e := busResource(context.Background(), f.Code)
		t.Log("resource found", len(uri) > 0, e)
		prefix := ""
		if section == "无码" {
			prefix = "/uncensored"
		}
		for _, pair := range [][2]string{{"star", "/actresses"}, {"genre", "/genre"}} {
			doc, err := busGet(context.Background(), prefix+pair[1], "")
			if err != nil {
				t.Error(err)
				continue
			}
			count := 0
			for _, opt := range properties(doc) {
				if opt.Kind == pair[0] {
					count++
				}
			}
			t.Log(section, pair[0], count)
			if pair[0] == "star" {
				second, err := busGet(context.Background(), prefix+"/actresses/2", "")
				if err != nil || !parseBus(doc).More || len(properties(second)) == 0 {
					t.Error("actor pagination", err)
				}
			}
			if count == 0 {
				t.Error("no options")
			}
		}
	}
}
func TestBrowseParser(t *testing.T) {
	n, _ := html.Parse(strings.NewReader(`<div class="item"><img src="/pics/thumb/test.jpg" title="Sample"><date>ABC-001</date><date>2025-01-02</date></div><a id="next"></a><a href="/series/xy">Sample series</a>`))
	p := parseBus(n)
	if len(p.Items) != 1 || !p.More || p.Items[0].Code != "ABC-001" || len(properties(n)) != 1 {
		t.Fatal(p)
	}
}
