package main

import (
	"errors"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"runtime"
	"time"

	"kanjuba/backend/internal/server"
	"kanjuba/backend/internal/webui"
)

func main() {
	dir, err := os.UserConfigDir()
	if err != nil && runtime.GOOS != "android" {
		log.Print(err)
		return
	}
	app := server.New(webui.Files(), dir)
	listener, err := net.Listen("tcp", app.Addr)
	restarted := runtime.GOOS == "windows" && len(os.Args) == 2 && os.Args[1] == "--restarted"
	if restarted {
		for i := 0; i < 60 && err != nil; i++ {
			time.Sleep(200 * time.Millisecond)
			listener, err = net.Listen("tcp", app.Addr)
		}
		if err == nil {
			server.StopWhenIdle(app, 5*time.Minute)
		}
	}
	if runtime.GOOS == "windows" && len(os.Args) == 1 {
		exec.Command("rundll32", "url.dll,FileProtocolHandler", "http://"+app.Addr).Start()
		if err == nil {
			server.StopWhenIdle(app, 5*time.Minute)
		}
	}
	if err != nil {
		log.Print(err)
		return
	}
	if err = app.Serve(listener); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Print(err)
	}
}
