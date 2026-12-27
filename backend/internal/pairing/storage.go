package pairing

import (
	"encoding/json"
	"os"
	"path/filepath"
)

type credentials struct {
	Key   []byte
	Token string
}

func newHub(path string) *hub {
	h := &hub{path: path, log: journal{}}
	if b, e := os.ReadFile(path); e == nil {
		if json.Unmarshal(b, &h.auth) != nil {
			h.auth = credentials{}
		}
	}
	return h
}

func (h *hub) persist(token string) error {
	if err := os.MkdirAll(filepath.Dir(h.path), 0700); err != nil {
		return err
	}
	b, _ := json.Marshal(credentials{h.auth.Key, token})
	if err := os.WriteFile(h.path+".tmp", b, 0600); err != nil {
		return err
	}
	if err := os.Rename(h.path+".tmp", h.path); err != nil {
		return err
	}
	h.auth.Token = token
	return nil
}
