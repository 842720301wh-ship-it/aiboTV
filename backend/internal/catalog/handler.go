package catalog

import (
	_ "embed"
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"sort"
	"strings"

	"kanjuba/backend/internal/httpx"
)

//go:embed providers.json
var providers []byte
var sources map[string]string

func init() {
	if err := json.Unmarshal(providers, &sources); err != nil {
		panic(err)
	}
}

type Handler struct {
	Client *http.Client
	reg    *registry
}

func (h Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	urls := sources
	if h.reg != nil {
		if s := h.reg.current.Load(); s != nil {
			urls = s.urls
			if q.Get("providers") == "1" && q.Has("meta") {
				httpx.JSON(w, s)
				return
			}
		}
	}
	if q.Get("providers") == "1" && q.Has("meta") {
		names := map[string]string{}
		for id := range urls {
			names[id] = id
		}
		httpx.JSON(w, snapshot{Names: names})
		return
	}
	if q.Get("providers") == "1" {
		names := make([]string, 0, len(urls))
		for n := range urls {
			names = append(names, n)
		}
		sort.Strings(names)
		httpx.JSON(w, names)
		return
	}
	src := q.Get("src")
	base, ok := urls[src]
	if !ok {
		http.Error(w, "片源无效", 400)
		return
	}
	params := url.Values{"ac": {"detail"}}
	if q.Get("categories") == "1" {
		params.Set("ac", "list")
	}
	for _, k := range []string{"ids", "t", "pg", "wd"} {
		v := strings.TrimSpace(q.Get(k))
		if v == "" {
			continue
		}
		if len(v) > 180 || k != "wd" && !number.MatchString(v) {
			http.Error(w, "参数无效", 400)
			return
		}
		params.Set(k, v)
	}
	req, _ := http.NewRequestWithContext(r.Context(), "GET", base+"?"+params.Encode(), nil)
	res, e := h.Client.Do(req)
	if e != nil {
		http.Error(w, "片源连接失败", 502)
		return
	}
	defer res.Body.Close()
	var data struct {
		List      []map[string]any
		Pagecount any
		Class     []struct {
			ID     any    `json:"type_id"`
			Parent any    `json:"type_pid"`
			Name   string `json:"type_name"`
		} `json:"class"`
	}
	if res.StatusCode != 200 || json.NewDecoder(io.LimitReader(res.Body, 12<<20)).Decode(&data) != nil || data.List == nil {
		http.Error(w, "片源暂不可用", 502)
		return
	}

	if params.Get("ac") == "list" {
		httpx.JSON(w, map[string]any{"categories": data.Class})
		return
	}
	httpx.JSON(w, map[string]any{"items": normalize(data.List, src, params.Get("ids")), "pages": data.Pagecount})
}
