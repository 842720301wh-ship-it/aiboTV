package catalog

import (
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"strings"

	"kanjuba/backend/internal/httpx"
)

var sources = map[string]string{
	"金鹰":   "https://jyzyapi.com/api.php/provide/vod/",
	"红牛":   "https://www.hongniuzy2.com/api.php/provide/vod/",
	"如意":   "https://cj.rycjapi.com/api.php/provide/vod/",
	"iKun": "https://ikunzyapi.com/api.php/provide/vod/",
}

type Handler struct{ Client *http.Client }

func (h Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	src := q.Get("src")
	base, ok := sources[src]
	if !ok {
		http.Error(w, "片源无效", 400)
		return
	}
	params := url.Values{"ac": {"detail"}}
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
	}
	if res.StatusCode != 200 || json.NewDecoder(io.LimitReader(res.Body, 12<<20)).Decode(&data) != nil || data.List == nil {
		http.Error(w, "片源暂不可用", 502)
		return
	}

	httpx.JSON(w, map[string]any{"items": normalize(data.List, src, params.Get("ids")), "pages": data.Pagecount})
}
