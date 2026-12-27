//go:build !embedded

package webui

import (
	"io/fs"
	"os"
)

func Files() fs.FS { return os.DirFS("backend/internal/webui/dist") }
