package updates

import (
	"archive/zip"
	"debug/pe"
	_ "embed"
	"errors"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
)

//go:embed apply.ps1
var applyScript string

const files = "Kanjuba.exe Service.exe Microsoft.Web.WebView2.Core.dll Microsoft.Web.WebView2.WinForms.dll WebView2Loader.dll"

func unpack(path, dir string) error {
	z, err := zip.OpenReader(path)
	if err != nil {
		return err
	}
	defer z.Close()
	required := map[string]bool{}
	for _, name := range strings.Fields(files) {
		required[name] = true
	}
	remaining := int64(maxPackage)
	for _, entry := range z.File {
		if !required[entry.Name] || !entry.Mode().IsRegular() || entry.UncompressedSize64 > uint64(remaining) {
			return errors.New("invalid archive entry")
		}
		delete(required, entry.Name)
		target := filepath.Join(dir, entry.Name)
		src, err := entry.Open()
		if err != nil {
			return err
		}
		dst, err := os.OpenFile(target, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
		if err != nil {
			src.Close()
			return err
		}
		n, err := io.Copy(dst, io.LimitReader(src, remaining+1))
		src.Close()
		closeErr := dst.Close()
		if err != nil || closeErr != nil || n > remaining {
			return errors.New("invalid file")
		}
		remaining -= n
		binary, err := pe.Open(target)
		if err != nil {
			return err
		}
		binary.Close()
	}
	if len(required) != 0 {
		return errors.New("incomplete archive")
	}
	return nil
}

func replaceWindows(current, path string) error {
	if filepath.Base(current) != "Service.exe" {
		return errors.New("请使用桌面版更新")
	}
	dir, err := os.MkdirTemp(filepath.Dir(current), ".aiboTV-update-")
	if err != nil {
		return errors.New("无法创建更新目录")
	}
	if unpack(path, dir) != nil {
		os.RemoveAll(dir)
		return errors.New("更新包损坏或文件不完整")
	}
	shell := filepath.Join(os.Getenv("SystemRoot"), "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
	cmd := exec.Command(shell, "-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", applyScript)
	cmd.Dir = filepath.Dir(current)
	cmd.Env = append(os.Environ(), "AIBOTV_FILES="+files, "AIBOTV_STAGE="+dir)
	if cmd.Start() != nil {
		os.RemoveAll(dir)
		return errors.New("更新助手启动失败")
	}
	return nil
}
