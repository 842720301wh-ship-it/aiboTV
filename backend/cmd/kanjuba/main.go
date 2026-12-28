package main

import (
	"fmt"
	"io"
	"kanjuba/backend/internal/server"
	"kanjuba/backend/internal/webui"
	"net"
	"os"
	"runtime"
)

func main() {
	dir, _ := os.UserConfigDir()
	desktop := runtime.GOOS == "windows" && len(os.Args) > 1 && os.Args[1] == "--desktop"
	if desktop {
		server.Address = "127.0.0.1:17630"
	}
	app := server.New(webui.Files(), dir)
	l, err := net.Listen("tcp", app.Addr)
	if err != nil {
		return
	}
	if desktop {
		fmt.Println("ready")
		go func() { io.Copy(io.Discard, os.Stdin); app.Close() }()
	}
	app.Serve(l)
}
