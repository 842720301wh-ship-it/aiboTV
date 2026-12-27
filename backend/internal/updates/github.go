package updates

import (
	"context"
	"encoding/json"
	"encoding/xml"
	"errors"
	"html"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
)

const project = "/842720301wh-ship-it/aiboTV/releases"
const releases = "https://github.com" + project
const releaseAPI = "https://api.github.com/repos" + project + "/latest"

type download struct {
	Digest string `json:"digest,omitempty"`
	Name   string `json:"name"`
	URL    string `json:"browser_download_url"`
	Size   int64  `json:"size"`
}

type releaseInfo struct {
	Tag       string     `json:"tag_name"`
	Notes     string     `json:"body"`
	Published string     `json:"published_at"`
	Assets    []download `json:"assets"`
}

type lookup struct {
	Release *releaseInfo `json:"release"`
	Route   string       `json:"route"`
	Checked int64        `json:"checked"`
	Stale   bool         `json:"stale"`
}

var tags = regexp.MustCompile("<[^>]*>")
var assetLinks = regexp.MustCompile(`href="([^"]+)"`)
var blankPage = regexp.MustCompile(`(?i)there aren.{1,10}t any releases here`)

func (s *Service) githubGet(ctx context.Context, address string) ([]byte, string, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", address, nil)
	if err != nil {
		return nil, "", err
	}
	req.Header.Set("User-Agent", "Kanjuba-Updates")
	res, err := s.client.Do(req)
	if err != nil {
		return nil, "", err
	}
	defer res.Body.Close()
	if address == releaseAPI && (res.StatusCode == 403 || res.StatusCode == 429) {
		until, e := strconv.ParseInt(res.Header.Get("X-RateLimit-Reset"), 10, 64)
		now := time.Now().Unix()
		if e != nil || until < now || until > now+3600 {
			until = now + 300
		}
		s.cooldown.Store(until)
	}
	if res.StatusCode != 200 || res.Request.URL.Host != req.URL.Host {
		return nil, "", errors.New("unavailable")
	}
	data, e := io.ReadAll(io.LimitReader(res.Body, 4<<20))
	return data, res.Request.URL.Path, e
}

func (s *Service) fromAPI(ctx context.Context) lookup {
	if time.Now().Unix() < s.cooldown.Load() {
		return lookup{}
	}
	data, _, err := s.githubGet(ctx, releaseAPI)
	var item releaseInfo
	if err != nil || json.Unmarshal(data, &item) != nil || item.Tag == "" {
		return lookup{}
	}
	return lookup{Release: &item, Route: "GitHub API"}
}

type atomFeed struct {
	XMLName xml.Name `xml:"feed"`
	ID      string   `xml:"id"`
	Entries []struct {
		Link struct {
			Href string `xml:"href,attr"`
		} `xml:"link"`
		Content string `xml:"content"`
		Updated string `xml:"updated"`
	} `xml:"entry"`
}

func (s *Service) fromWeb(ctx context.Context) lookup {
	feed := make(chan *atomFeed, 1)
	go func() {
		data, _, err := s.githubGet(ctx, releases+".atom")
		var f atomFeed
		if err == nil && xml.Unmarshal(data, &f) == nil && strings.HasSuffix(f.ID, releases) {
			feed <- &f
		} else {
			feed <- nil
		}
	}()
	data, path, err := s.githubGet(ctx, releases+"/latest")
	if err == nil && path == project && blankPage.Match(data) {
		return lookup{Route: "GitHub Releases"}
	}
	tag, ok := strings.CutPrefix(path, project+"/tag/")
	if !ok || tag == "" {
		select {
		case f := <-feed:
			if f != nil && len(f.Entries) == 0 {
				return lookup{Route: "GitHub Atom"}
			}
		case <-ctx.Done():
		}
		return lookup{}
	}
	item := &releaseInfo{Tag: tag}
	extra, cancel := context.WithTimeout(ctx, 2500*time.Millisecond)
	defer cancel()
	assets, _, _ := s.githubGet(extra, releases+"/expanded_assets/"+url.PathEscape(tag))
	for _, m := range assetLinks.FindAllSubmatch(assets, -1) {
		p := html.UnescapeString(string(m[1]))
		if !strings.HasPrefix(p, project+"/download/"+url.PathEscape(tag)+"/") {
			continue
		}
		name, e := url.PathUnescape(p[strings.LastIndex(p, "/")+1:])
		if e == nil {
			item.Assets = append(item.Assets, download{Name: name, URL: "https://github.com" + p})
		}
	}
	select {
	case f := <-feed:
		if f != nil {
			for _, entry := range f.Entries {
				link, _ := url.PathUnescape(entry.Link.Href)
				if link == releases+"/tag/"+tag {
					item.Notes = strings.TrimSpace(html.UnescapeString(tags.ReplaceAllString(entry.Content, "")))
					item.Published = entry.Updated
					break
				}
			}
		}
	case <-extra.Done():
	}
	return lookup{Release: item, Route: "GitHub Releases"}
}
