package pairing

import (
	"bytes"
	"crypto/tls"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"time"

	"kanjuba/backend/internal/httpx"
)

func relay(w http.ResponseWriter, r *http.Request, a action) {
	if !lan(a.IP) {
		w.WriteHeader(400)
		return
	}
	addr := net.JoinHostPort(a.IP, syncPort)
	cfg := &tls.Config{MinVersion: tls.VersionTLS13, InsecureSkipVerify: true, VerifyConnection: func(c tls.ConnectionState) error {
		if len(c.PeerCertificates) == 0 || a.Op != "probe" && fingerprint(c.PeerCertificates[0]) != a.Pin {
			return errors.New("设备不匹配")
		}
		return nil
	}}
	if a.Op == "probe" {
		d := tls.Dialer{NetDialer: &net.Dialer{Timeout: 4 * time.Second}, Config: cfg}
		conn, e := d.DialContext(r.Context(), "tcp4", addr)
		if e != nil {
			w.WriteHeader(503)
			return
		}
		defer conn.Close()
		httpx.JSON(w, map[string]string{"pin": fingerprint(conn.(*tls.Conn).ConnectionState().PeerCertificates[0])})
		return
	}
	if len(a.Pin) != 64 {
		w.WriteHeader(400)
		return
	}
	c := http.Client{Transport: &http.Transport{TLSClientConfig: cfg, DisableKeepAlives: true}, Timeout: 6 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	b, _ := json.Marshal(a)
	req, _ := http.NewRequestWithContext(r.Context(), "POST", "https://"+addr+"/"+a.Op, bytes.NewReader(b))
	res, e := c.Do(req)
	if e != nil {
		w.WriteHeader(503)
		return
	}
	defer res.Body.Close()
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(res.StatusCode)
	io.Copy(w, io.LimitReader(res.Body, 6<<20))
}
