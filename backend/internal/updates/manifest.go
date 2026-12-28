package updates

import (
	"context"
	"encoding/json"
	"io"
	"regexp"
	"strings"
)

func archiveName(tag string) string { return "aiboTV-" + strings.TrimLeft(tag, "vV") + "-full.zip" }

var digestPattern = regexp.MustCompile("^sha256:[0-9a-fA-F]{64}$")

func (s *Service) manifest(ctx context.Context) lookup {
	res, err := s.fetch(ctx, releases+"/latest/download/latest.json")
	if err != nil {
		return lookup{}
	}
	defer res.Body.Close()
	var item releaseInfo
	data, err := io.ReadAll(io.LimitReader(res.Body, 1<<20))
	if err != nil || json.Unmarshal(data, &item) != nil || !versionPattern.MatchString(item.Tag) {
		return lookup{}
	}
	for _, a := range item.Assets {
		if a.Name == archiveName(item.Tag) && a.URL == releases+"/download/"+item.Tag+"/"+a.Name && a.Size > 0 && a.Size <= maxPackage && digestPattern.MatchString(a.Digest) {
			item.Assets = []download{a}
			return lookup{Release: &item, Route: "GitHub latest.json"}
		}
	}
	return lookup{}
}
