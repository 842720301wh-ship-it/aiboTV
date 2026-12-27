package updates

import (
	"debug/buildinfo"
	"debug/pe"
	"errors"
	"os"
	"os/exec"
	"strings"
)

func windowsPackage(path string) bool {
	info, e := buildinfo.ReadFile(path)
	if e != nil || info.Path != "kanjuba/backend/cmd/kanjuba" {
		return false
	}
	f, e := pe.Open(path)
	if e != nil {
		return false
	}
	defer f.Close()
	return f.Machine == pe.IMAGE_FILE_MACHINE_AMD64 && f.Characteristics&pe.IMAGE_FILE_DLL == 0
}

func matchesVersion(path, tag string) bool {
	info, err := buildinfo.ReadFile(path)
	if err != nil {
		return false
	}
	for _, setting := range info.Settings {
		if setting.Key != "-ldflags" {
			continue
		}
		for _, flag := range strings.Fields(setting.Value) {
			if v, found := strings.CutPrefix(flag, "kanjuba/backend/internal/updates.Version="); found {
				return versionPattern.MatchString(v) && !newer(tag, v) && !newer(v, tag)
			}
		}
	}
	return false
}

func replaceWindows(current, staged, tag string) error {
	if !windowsPackage(staged) || !matchesVersion(staged, tag) {
		return errors.New("安装包与 Windows 版不匹配")
	}
	return swapProgram(current, staged, func(path string) error {
		return exec.Command(path, "--restarted").Start()
	})
}

func swapProgram(current, staged string, start func(string) error) error {
	backup := current + ".previous"
	if _, e := os.Lstat(backup); e == nil && !windowsPackage(backup) {
		return errors.New("备份路径已被占用")
	}
	if e := os.Rename(current, backup); e != nil {
		return errors.New("无法备份原程序，请检查文件权限")
	}
	rollback := func() error {
		if os.Rename(backup, current) != nil {
			return errors.New("请从 .previous 文件恢复原程序")
		}
		return errors.New("替换或启动失败，已恢复原程序")
	}
	if os.Rename(staged, current) != nil {
		return rollback()
	}
	if start(current) != nil {
		return rollback()
	}
	return nil
}
