//go:build embedded

package webui

import (
	"embed"
	"io/fs"
)

//go:embed dist
var site embed.FS

func Files() fs.FS {
	root, err := fs.Sub(site, "dist")
	if err != nil {
		panic(err)
	}
	return root
}
