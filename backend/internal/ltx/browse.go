package ltx

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"golang.org/x/net/html"
)

const busOrigin = "https://www.javbus.com"

var busClient = &http.Client{Timeout: 14 * time.Second, CheckRedirect: func(req *http.Request, via []*http.Request) error {
	if req.URL.Host != "www.javbus.com" || req.URL.Scheme != "https" || len(via) > 4 {
		return errors.New("unexpected redirect")
	}
	return nil
}}
var busID = regexp.MustCompile("^[A-Za-z0-9_-]{1,80}$")
var busFilter = regexp.MustCompile("^/(?:uncensored/)?(genre|studio|star|director|series|label)/([a-zA-Z0-9_-]+)$")
var gidPattern = regexp.MustCompile("var gid *= *([0-9]+)")
var ucPattern = regexp.MustCompile("var uc *= *([0-9]+)")

type busFilm struct {
	Code, Title, Date, Image string
	Tags                     []string
}
type busPage struct {
	Items []busFilm
	More  bool
}
type busProperty struct{ Kind, ID, Name string }

func busGet(ctx context.Context, path, referer string) (*html.Node, error) {
	req, e := http.NewRequestWithContext(ctx, "GET", busOrigin+path, nil)
	if e != nil {
		return nil, e
	}
	req.Header.Set("Accept-Language", "zh-CN,zh;q=0.9,en-US;q=0.8,en;q=0.7")
	req.Header.Set("User-Agent", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.114 Safari/537.36")
	if referer == "" {
		req.AddCookie(&http.Cookie{Name: "existmag", Value: "mag"})
	} else {
		req.Header.Set("Referer", busOrigin+"/"+referer)
	}
	res, e := busClient.Do(req)
	if e != nil {
		return nil, e
	}
	defer res.Body.Close()
	if res.StatusCode != 200 || res.Request.URL.Path == "/doc/driver-verify" {
		return nil, fmt.Errorf("directory unavailable: %d %s", res.StatusCode, res.Request.URL.Path)
	}
	return html.Parse(io.LimitReader(res.Body, 4<<20))
}
func nodeText(n *html.Node) string {
	var b strings.Builder
	for d := range n.Descendants() {
		if d.Type == html.TextNode {
			b.WriteString(d.Data)
		}
	}
	return strings.TrimSpace(b.String())
}
func hasClass(n *html.Node, k string) bool {
	return strings.Contains(" "+attr(n, "class")+" ", " "+k+" ")
}
func parseBus(root *html.Node) busPage {
	out := busPage{Items: []busFilm{}}
	for n := range root.Descendants() {
		if attr(n, "id") == "next" {
			out.More = true
		}
		if !hasClass(n, "item") {
			continue
		}
		f := busFilm{}
		for d := range n.Descendants() {
			if d.Type != html.ElementNode {
				continue
			}
			switch d.Data {
			case "img":
				if f.Image != "" {
					continue
				}
				f.Title = attr(d, "title")
				src := attr(d, "src")
				if strings.HasPrefix(src, "/pics/") || strings.HasPrefix(src, "/imgs/thumbs/") {
					src = busOrigin + src
				}
				if strings.HasPrefix(src, busOrigin+"/pics/") || strings.HasPrefix(src, busOrigin+"/imgs/thumbs/") {
					f.Image = src
				}
			case "date":
				if f.Code == "" {
					f.Code = nodeText(d)
				} else {
					f.Date = nodeText(d)
				}
			case "button":
				if tag := nodeText(d); tag != "" {
					f.Tags = append(f.Tags, tag)
				}
			}
		}
		if busID.MatchString(f.Code) {
			out.Items = append(out.Items, f)
		}
	}
	return out
}
func properties(root *html.Node) []busProperty {
	for n := range root.Descendants() {
		if hasClass(n, "info") && n.Data == "div" {
			root = n
			break
		}
	}
	rows := []busProperty{}
	seen := map[string]bool{}
	for n := range root.Descendants() {
		if n.Data != "a" {
			continue
		}
		u, e := url.Parse(attr(n, "href"))
		if e != nil {
			continue
		}
		m := busFilter.FindStringSubmatch(u.Path)
		if m == nil || seen[u.Path] {
			continue
		}
		label := nodeText(n)
		if label == "" && m[1] == "star" {
			for child := range n.Descendants() {
				if child.Data == "img" {
					label = attr(child, "title")
					if label == "" {
						label = attr(child, "alt")
					}
					break
				}
			}
		}
		if label == "" {
			continue
		}
		seen[u.Path] = true
		rows = append(rows, busProperty{m[1], m[2], label})
	}
	return rows
}
func busListing(ctx context.Context, section string, page int, filter string) (busPage, error) {
	path := ""
	if section == "无码" {
		path = "/uncensored"
	} else if section != "有码" {
		return busPage{}, errors.New("bad section")
	}
	if page < 1 || page > 99999 {
		return busPage{}, errors.New("bad page")
	}
	if filter != "" {
		if !busFilter.MatchString("/"+filter) || strings.Count(filter, "/") != 1 {
			return busPage{}, errors.New("bad filter")
		}
		path += "/" + filter
		if page > 1 {
			path += "/" + strconv.Itoa(page)
		}
	} else if page > 1 {
		path += "/page/" + strconv.Itoa(page)
	}
	if path == "" {
		path = "/"
	}
	root, e := busGet(ctx, path, "")
	if e != nil {
		return busPage{}, e
	}
	out := parseBus(root)
	if len(out.Items) == 0 && filter == "" {
		return out, errors.New("no movie items")
	}
	return out, nil
}
func busResource(ctx context.Context, code string) ([]string, error) {
	root, e := busGet(ctx, "/"+code, code)
	if e != nil {
		return nil, e
	}
	s := nodeText(root)
	gid, uc := gidPattern.FindStringSubmatch(s), ucPattern.FindStringSubmatch(s)
	if gid == nil || uc == nil {
		return nil, errors.New("missing resource info")
	}
	root, e = busGet(ctx, "/ajax/uncledatoolsbyajax.php?lang=zh&gid="+gid[1]+"&uc="+uc[1], code)
	if e != nil {
		return nil, e
	}
	return magnets(root), nil
}

type onlineLibrary struct {
	mu     sync.Mutex
	listed map[string]string
}

func (b *onlineLibrary) known(code string) bool {
	b.mu.Lock()
	defer b.mu.Unlock()
	_, ok := b.listed[code]
	return ok
}
func (b *onlineLibrary) serve(w http.ResponseWriter, r *http.Request) {
	query := r.URL.Query()
	if r.URL.Path == "/api/ltx/options" {
		kind := query.Get("kind")
		path := "/genre"
		if kind == "star" {
			path = "/actresses"
			page, err := strconv.Atoi(query.Get("page"))
			if err != nil || page < 1 || page > 9999 {
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			if page > 1 {
				path += "/" + strconv.Itoa(page)
			}
		} else if kind != "genre" {
			w.WriteHeader(400)
			return
		}
		if query.Get("section") == "无码" {
			path = "/uncensored" + path
		}
		root, e := busGet(r.Context(), path, "")
		if e != nil {
			http.Error(w, "目录加载失败", 502)
			return
		}
		items := []busProperty{}
		for _, item := range properties(root) {
			if item.Kind == kind {
				items = append(items, item)
			}
		}
		json.NewEncoder(w).Encode(map[string]any{"Items": items, "More": kind == "star" && parseBus(root).More})
		return
	}
	if r.URL.Path == "/api/ltx/detail" {
		code := query.Get("id")
		if !b.known(code) {
			w.WriteHeader(400)
			return
		}
		root, e := busGet(r.Context(), "/"+code, code)
		if e != nil {
			http.Error(w, "影片资料暂时无法加载", 502)
			return
		}
		json.NewEncoder(w).Encode(properties(root))
		return
	}
	page, _ := strconv.Atoi(query.Get("page"))
	result, e := busListing(r.Context(), query.Get("section"), page, query.Get("filter"))
	if e != nil {
		http.Error(w, "在线目录暂时无法加载", 502)
		return
	}
	b.mu.Lock()
	for i, f := range result.Items {
		b.listed[f.Code] = f.Image
		if f.Image != "" {
			result.Items[i].Image = "/api/ltx/cover?id=" + url.QueryEscape(f.Code)
		}
	}
	b.mu.Unlock()
	json.NewEncoder(w).Encode(result)
}

var thumb = regexp.MustCompile(`/pics/thumb/([^/?#]+)\.([a-zA-Z0-9]+)$`)

func (b *onlineLibrary) cover(w http.ResponseWriter, r *http.Request) {
	if !strings.HasPrefix(r.Host, "127.0.0.1:") || r.Header.Get("Sec-Fetch-Site") == "cross-site" {
		w.WriteHeader(403)
		return
	}
	b.mu.Lock()
	src := b.listed[r.URL.Query().Get("id")]
	b.mu.Unlock()
	if src == "" {
		w.WriteHeader(404)
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	full := thumb.ReplaceAllString(src, "/pics/cover/${1}_b.$2")
	for _, addr := range []string{full, src} {
		req, err := http.NewRequestWithContext(r.Context(), "GET", addr, nil)
		if err != nil {
			break
		}
		req.Header.Set("Referer", busOrigin+"/")
		res, err := busClient.Do(req)
		if err == nil {
			typ := strings.Split(res.Header.Get("Content-Type"), ";")[0]
			if res.StatusCode == 200 && (typ == "image/jpeg" || typ == "image/png" || typ == "image/webp") {
				w.Header().Set("Content-Type", typ)
				w.Header().Set("X-Content-Type-Options", "nosniff")
				io.Copy(w, io.LimitReader(res.Body, 8<<20))
				res.Body.Close()
				return
			}
			res.Body.Close()
		}
		if full == src {
			break
		}
	}
	w.WriteHeader(502)
}
