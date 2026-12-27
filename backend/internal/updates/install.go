package updates

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
)

var Version string
var AndroidCache string
var versionPattern = regexp.MustCompile(`^[vV]?([0-9]{1,9})\.([0-9]{1,9})(?:\.([0-9]{1,9}))?(?:\+[a-zA-Z0-9.-]+)?$`)

const maxPackage = 256 << 20

func newer(next, current string) bool {
	a, b := versionPattern.FindStringSubmatch(next), versionPattern.FindStringSubmatch(current)
	if a == nil || b == nil {
		return false
	}
	for i := 1; i <= 3; i++ {
		x, _ := strconv.Atoi(a[i])
		y, _ := strconv.Atoi(b[i])
		if x != y {
			return x > y
		}
	}
	return false
}

type progress struct {
	Phase    string `json:"phase"`
	Received int64  `json:"received,omitempty"`
	Total    int64  `json:"total,omitempty"`
	Message  string `json:"message,omitempty"`
}

func allowedRedirect(req *http.Request, via []*http.Request) error {
	host := req.URL.Host
	if len(via) > 5 || req.URL.Scheme != "https" || req.URL.User != nil || (host != "github.com" && host != "release-assets.githubusercontent.com" && host != "objects.githubusercontent.com" && host != "github-releases.githubusercontent.com") {
		return errors.New("下载地址无效")
	}
	return nil
}

func (s *Service) fetch(ctx context.Context, address string) (*http.Response, error) {
	req, e := http.NewRequestWithContext(ctx, http.MethodGet, address, nil)
	if e != nil {
		return nil, e
	}
	req.Header.Set("User-Agent", "Kanjuba-Updater")
	c := &http.Client{Timeout: 10 * time.Minute, Transport: s.client.Transport, CheckRedirect: allowedRedirect}
	res, e := c.Do(req)
	if e != nil {
		return nil, e
	}
	if res.StatusCode != http.StatusOK {
		res.Body.Close()
		return nil, errors.New("无法获取更新文件")
	}
	return res, nil
}

func (s *Service) checksum(ctx context.Context, tag string, a download) (string, error) {
	hash := strings.TrimPrefix(strings.ToLower(a.Digest), "sha256:")
	if hash == "" {
		res, e := s.fetch(ctx, releases+"/download/"+url.PathEscape(tag)+"/SHA256SUMS")
		if e != nil {
			return "", errors.New("未找到 SHA256SUMS，请联系发布者")
		}
		defer res.Body.Close()
		raw, e := io.ReadAll(io.LimitReader(res.Body, 65536))
		if e != nil {
			return "", errors.New("校验清单读取失败")
		}
		for _, line := range strings.Split(string(raw), "\n") {
			fields := strings.Fields(line)
			if len(fields) == 2 && strings.TrimPrefix(fields[1], "*") == a.Name {
				hash = strings.ToLower(fields[0])
				break
			}
		}
	}
	if b, e := hex.DecodeString(hash); e != nil || len(b) != sha256.Size {
		return "", errors.New("更新包缺少有效校验值")
	}
	return hash, nil
}

func (s *Service) stage(ctx context.Context, dir, tag string, a download, report func(progress)) (string, error) {
	if !versionPattern.MatchString(tag) || a.Name == "" || strings.ContainsAny(a.Name, "/\\\x00") || a.Size < 0 || a.Size > maxPackage {
		return "", errors.New("安装包信息无效")
	}
	address := releases + "/download/" + url.PathEscape(tag) + "/" + url.PathEscape(a.Name)
	u, e := url.Parse(a.URL)
	if e != nil || u.Scheme != "https" || u.Host != "github.com" || u.User != nil || u.Path != project+"/download/"+tag+"/"+a.Name {
		return "", errors.New("安装包来源无效")
	}
	expected, e := s.checksum(ctx, tag, a)
	if e != nil {
		return "", e
	}
	res, e := s.fetch(ctx, address)
	if e != nil {
		return "", errors.New("下载失败，请检查网络后重试")
	}
	defer res.Body.Close()
	total := res.ContentLength
	if total > maxPackage || a.Size > 0 && total >= 0 && total != a.Size {
		return "", errors.New("安装包大小不匹配")
	}
	if total < 0 {
		total = a.Size
	}
	f, e := os.CreateTemp(dir, ".aiboTV-*.part")
	if e != nil {
		return "", errors.New("更新目录不可写，请检查权限")
	}
	path := f.Name()
	keep := false
	defer func() {
		f.Close()
		if !keep {
			os.Remove(path)
		}
	}()
	hasher := sha256.New()
	writer := io.MultiWriter(f, hasher)
	var count int64
	var last time.Time
	buf := make([]byte, 64*1024)
	for {
		n, readErr := res.Body.Read(buf)
		if n > 0 {
			count += int64(n)
			if count > maxPackage {
				return "", errors.New("更新文件超出大小限制")
			}
			if _, e = writer.Write(buf[:n]); e != nil {
				return "", errors.New("写入失败，请检查剩余空间")
			}
			if time.Since(last) > 150*time.Millisecond {
				report(progress{Phase: "download", Received: count, Total: total})
				last = time.Now()
			}
		}
		if readErr == io.EOF {
			break
		}
		if readErr != nil {
			return "", errors.New("下载中断，请重试")
		}
	}
	report(progress{Phase: "verify", Received: count, Total: count})
	if count == 0 || total > 0 && count != total || hex.EncodeToString(hasher.Sum(nil)) != expected {
		return "", errors.New("更新包校验失败，已取消安装")
	}
	if f.Sync() != nil || f.Close() != nil {
		return "", errors.New("保存更新包失败")
	}
	if ctx.Err() != nil {
		return "", ctx.Err()
	}
	keep = true
	return path, nil
}

func (s *Service) selectPackage(tag, name string) (download, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	info := s.cached.Release
	if info == nil || tag != info.Tag || !newer(tag, Version) || time.Since(time.UnixMilli(s.cached.Checked)) > 24*time.Hour {
		return download{}, false
	}
	for _, a := range info.Assets {
		if a.Name != name {
			continue
		}
		ext := strings.ToLower(filepath.Ext(name))
		if runtime.GOOS == "windows" && ext == ".exe" || runtime.GOOS == "android" && ext == ".apk" {
			return a, true
		}
	}
	return download{}, false
}

func (s *Service) Install(host string) http.Handler {
	var lock sync.Mutex
	restarting := false
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != host || r.Header.Get("X-Kanjuba") != "1" || r.Header.Get("Origin") != "http://"+host {
			w.WriteHeader(403)
			return
		}
		var choice struct{ Tag, Name string }
		if json.NewDecoder(http.MaxBytesReader(w, r.Body, 4096)).Decode(&choice) != nil {
			w.WriteHeader(400)
			return
		}
		a, ok := s.selectPackage(choice.Tag, choice.Name)
		if !ok {
			http.Error(w, "请重新检查更新", 409)
			return
		}
		if !lock.TryLock() {
			http.Error(w, "已有更新任务", 409)
			return
		}
		defer lock.Unlock()
		if restarting {
			http.Error(w, "正在重启", 409)
			return
		}
		w.Header().Set("Content-Type", "application/x-ndjson")
		w.Header().Set("Cache-Control", "no-store")
		report := func(p progress) { json.NewEncoder(w).Encode(p); http.NewResponseController(w).Flush() }
		fail := func(msg string) { report(progress{Phase: "error", Message: msg}) }
		dir := AndroidCache
		current, e := os.Executable()
		if runtime.GOOS == "windows" && e == nil {
			dir = filepath.Dir(current)
		}
		if dir == "" {
			fail("当前运行环境不支持安装")
			return
		}
		report(progress{Phase: "download", Total: a.Size})
		path, e := s.stage(r.Context(), dir, choice.Tag, a, report)
		if e != nil {
			fail(e.Error())
			return
		}
		defer os.Remove(path)
		if r.Context().Err() != nil {
			return
		}
		if runtime.GOOS == "android" {
			if os.Rename(path, filepath.Join(dir, "kanjuba-update.apk")) != nil {
				fail("保存安装包失败")
				return
			}
			report(progress{Phase: "android"})
			return
		}
		if e = replaceWindows(current, path, choice.Tag); e != nil {
			fail(e.Error())
			return
		}
		restarting = true
		report(progress{Phase: "restart"})
		time.AfterFunc(750*time.Millisecond, func() { os.Exit(0) })
	})
}
