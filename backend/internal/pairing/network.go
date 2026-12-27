package pairing

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/sha256"
	"crypto/tls"
	"crypto/x509"
	"encoding/hex"
	"math/big"
	"net"
	"net/http"
	"net/netip"
	"strings"
	"time"
)

const syncPort = "17629"

func fingerprint(cert *x509.Certificate) string {
	sum := sha256.Sum256(cert.RawSubjectPublicKeyInfo)
	return hex.EncodeToString(sum[:])
}

func (h *hub) listen() error {
	if h.server != nil {
		return nil
	}
	var key *ecdsa.PrivateKey
	var err error
	if len(h.auth.Key) == 0 {
		key, err = ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
		if err != nil {
			return err
		}
		h.auth.Key, err = x509.MarshalECPrivateKey(key)
	} else {
		key, err = x509.ParseECPrivateKey(h.auth.Key)
	}
	if err != nil {
		return err
	}
	template := &x509.Certificate{SerialNumber: big.NewInt(time.Now().UnixNano()), NotBefore: time.Now().Add(-time.Hour), NotAfter: time.Now().AddDate(1, 0, 0), KeyUsage: x509.KeyUsageDigitalSignature, ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth}}
	der, err := x509.CreateCertificate(rand.Reader, template, template, &key.PublicKey, key)
	if err != nil {
		return err
	}
	parsed, err := x509.ParseCertificate(der)
	if err != nil {
		return err
	}
	h.pin = fingerprint(parsed)
	cert := tls.Certificate{Certificate: [][]byte{der}, PrivateKey: key}
	ln, err := net.Listen("tcp4", ":"+syncPort)
	if err != nil {
		return err
	}
	h.server = &http.Server{Handler: http.HandlerFunc(h.receive), ReadTimeout: 8 * time.Second, WriteTimeout: 10 * time.Second, IdleTimeout: 15 * time.Second}
	go h.server.Serve(tls.NewListener(ln, &tls.Config{Certificates: []tls.Certificate{cert}, MinVersion: tls.VersionTLS13}))
	return nil
}

func lan(s string) bool {
	ip, e := netip.ParseAddr(s)
	return e == nil && ip.Is4() && ip.IsPrivate()
}

func addresses() []string {
	var primary, secondary []string
	adapters, _ := net.Interfaces()
	for _, adapter := range adapters {
		if adapter.Flags&net.FlagUp == 0 {
			continue
		}
		name := strings.ToLower(adapter.Name)
		virtual := strings.Contains(name, "virtual") || strings.Contains(name, "vethernet") || strings.Contains(name, "vmware") || strings.Contains(name, "vpn")
		addrs, _ := adapter.Addrs()
		for _, a := range addrs {
			ip, _, _ := strings.Cut(a.String(), "/")
			if !lan(ip) {
				continue
			}
			if virtual {
				secondary = append(secondary, ip)
			} else {
				primary = append(primary, ip)
			}
		}
	}
	return append(primary, secondary...)
}
