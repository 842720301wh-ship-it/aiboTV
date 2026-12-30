package catalog

import (
	"fmt"
	"html"
	"net/url"
	"regexp"
	"strings"
)

var tags = regexp.MustCompile("<[^>]*>")
var number = regexp.MustCompile("^[0-9]{1,12}$")

type episode struct {
	Name string `json:"name"`
	URL  string `json:"url"`
}

func parseLines(raw string) [][]episode {
	var lines [][]episode
	for _, block := range strings.Split(raw, "$$$") {
		var eps []episode
		for _, part := range strings.Split(block, "#") {
			label, link, ok := strings.Cut(part, "$")
			if !ok {
				label, link = "正片", part
			}
			u, e := url.Parse(strings.TrimSpace(link))
			if e != nil || u.Host == "" || (u.Scheme != "https" && u.Scheme != "http") {
				continue
			}
			p := strings.ToLower(u.Path)
			if strings.HasSuffix(p, ".m3u8") || strings.HasSuffix(p, ".mp4") || strings.HasSuffix(p, ".webm") {
				eps = append(eps, episode{label, u.String()})
			}
		}
		if len(eps) > 0 {
			lines = append(lines, eps)
		}
	}
	return lines
}

type Video struct {
	Area    string      `json:"area"`
	Genre   string      `json:"genre"`
	Updated string      `json:"updated"`
	DB      string      `json:"db"`
	Banner  string      `json:"banner"`
	Count   int         `json:"count"`
	ID      string      `json:"id"`
	Source  string      `json:"src"`
	Name    string      `json:"name"`
	Type    string      `json:"type"`
	Pic     string      `json:"pic"`
	Year    string      `json:"year"`
	Remarks string      `json:"remarks"`
	Lines   [][]episode `json:"lines,omitempty"`
	Actor   string      `json:"actor,omitempty"`
	Intro   string      `json:"intro,omitempty"`
}

func normalize(rows []map[string]any, src, idFilter string) []Video {
	items := make([]Video, 0, len(rows))
	for _, row := range rows {
		field := func(k string) string {
			if row[k] == nil {
				return ""
			}
			return strings.TrimSpace(html.UnescapeString(tags.ReplaceAllString(fmt.Sprint(row[k]), "")))
		}
		id := field("vod_id")
		lines := parseLines(field("vod_play_url"))
		if len(lines) == 0 || !number.MatchString(id) || idFilter != "" && id != idFilter {
			continue
		}

		item := Video{Area: field("vod_area"), Genre: field("vod_class"), Updated: field("vod_time"), DB: field("vod_douban_id"), Banner: field("vod_pic_slide"), Count: len(lines[0]), ID: id, Source: src, Name: field("vod_name"), Type: field("type_name"), Pic: field("vod_pic"), Year: field("vod_year"), Remarks: field("vod_remarks")}
		if idFilter != "" {
			item.Lines = lines
			item.Actor = field("vod_actor")
			item.Intro = field("vod_content")
		}
		items = append(items, item)
	}
	return items
}
