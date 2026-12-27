package updates

import (
	"bufio"
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"
)

func TestStage(t *testing.T) {
	dir := t.TempDir()
	payload := "test package"
	digest := fmt.Sprintf("%x", sha256.Sum256([]byte(payload)))
	a := download{Name: "看剧吧.exe", URL: releases + "/download/v2.0.0/看剧吧.exe", Size: int64(len(payload))}
	svc := New(&http.Client{Transport: transport(func(r *http.Request) (*http.Response, error) {
		body := payload
		switch r.URL.Path {
		case project + "/download/v2.0.0/SHA256SUMS":
			body = digest + "  " + a.Name + "\n"
		case project + "/download/v2.0.0/" + a.Name:
		default:
			t.Fatal(r.URL)
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(body)), ContentLength: -1}, nil
	})})
	for _, hash := range []string{"", "sha256:" + digest} {
		a.Digest = hash
		var phases []string
		path, e := svc.stage(t.Context(), dir, "v2.0.0", a, func(p progress) { phases = append(phases, p.Phase) })
		if e != nil {
			t.Fatal(e)
		}
		data, e := os.ReadFile(path)
		if e != nil || string(data) != payload || strings.Join(phases, ",") != "download,verify" {
			t.Fatal(e, phases)
		}
		os.Remove(path)
	}
	for _, kind := range []string{"hash", "size", "cancel", "origin"} {
		b := a
		ctx, cancel := context.WithCancel(t.Context())
		switch kind {
		case "hash":
			b.Digest = strings.Repeat("0", 64)
		case "size":
			b.Size++
		case "origin":
			b.URL = "https://example.com/other.exe"
		}
		_, e := svc.stage(ctx, dir, "v2.0.0", b, func(p progress) {
			if kind == "cancel" {
				cancel()
			}
		})
		cancel()
		entries, err := os.ReadDir(dir)
		if e == nil || err != nil || len(entries) != 0 {
			t.Fatal(kind, e, entries)
		}
	}
}

func TestInstallGuards(t *testing.T) {
	svc := New(http.DefaultClient)
	h := svc.Install("localhost")
	r := httptest.NewRequest("POST", "http://localhost/api/updates/install", strings.NewReader("{}"))
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != 403 {
		t.Fatal(w.Code)
	}
	r.Header.Set("Origin", "http://localhost")
	r.Header.Set("X-Kanjuba", "1")
	w = httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != 409 {
		t.Fatal(w.Code)
	}
	for _, tag := range []string{"v1.0.1", "1.0.2", "v2.0.0-rc.1", "../2.0.0"} {
		if newer(tag, "1.0.2") {
			t.Fatal(tag)
		}
	}
	if !newer("v1.0.10", "1.0.2") {
		t.Fatal("version")
	}
}

func TestRollback(t *testing.T) {
	dir := t.TempDir()
	current, staged := filepath.Join(dir, "app.exe"), filepath.Join(dir, "new")
	os.WriteFile(current, []byte("old"), 0600)
	os.WriteFile(staged, []byte("new"), 0600)
	err := swapProgram(current, staged, func(string) error { return errors.New("start failed") })
	data, e := os.ReadFile(current)
	if err == nil || e != nil || string(data) != "old" {
		t.Fatal(err, e)
	}
}

func TestLiveSwap(t *testing.T) {
	if runtime.GOOS != "windows" {
		t.Skip()
	}
	if os.Getenv("KANJUBA_SWAP_CHILD") == "1" {
		fmt.Println("ready")
		time.Sleep(20 * time.Second)
		return
	}
	dir := t.TempDir()
	current, staged := filepath.Join(dir, "app.exe"), filepath.Join(dir, "new.part")
	exe, e := os.Executable()
	if e != nil {
		t.Fatal(e)
	}
	data, e := os.ReadFile(exe)
	if e != nil {
		t.Fatal(e)
	}
	for _, path := range []string{current, staged} {
		if e = os.WriteFile(path, data, 0700); e != nil {
			t.Fatal(e)
		}
	}
	child := exec.Command(current, "-test.run=^TestLiveSwap$")
	child.Env = append(os.Environ(), "KANJUBA_SWAP_CHILD=1")
	out, e := child.StdoutPipe()
	if e != nil {
		t.Fatal(e)
	}
	if e = child.Start(); e != nil {
		t.Fatal(e)
	}
	defer func() { child.Process.Kill(); child.Wait() }()
	scanner := bufio.NewScanner(out)
	if !scanner.Scan() || scanner.Text() != "ready" {
		t.Fatal("test process unavailable")
	}
	if e = swapProgram(current, staged, func(path string) error { return exec.Command(path, "-test.run=^$").Run() }); e != nil {
		t.Fatal(e)
	}
	if _, e = os.Stat(current + ".previous"); e != nil {
		t.Fatal(e)
	}
}
