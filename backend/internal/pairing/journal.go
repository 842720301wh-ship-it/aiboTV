package pairing

import (
	"encoding/json"
	"strings"
	"time"
)

type change struct {
	At    int64           `json:"at"`
	Value json.RawMessage `json:"value,omitempty"`
}

type journal map[string]change

func (h *hub) merge(in journal) journal {
	for k, v := range in {
		if len(k) > 90 || (k != "cast:pc" && !strings.HasPrefix(k, "r:") && !strings.HasPrefix(k, "s:")) || v.At <= h.log[k].At || v.At > time.Now().Add(24*time.Hour).UnixMilli() || len(v.Value) > 8192 {
			continue
		}
		if len(h.log) >= 4000 && h.log[k].At == 0 {
			continue
		}
		h.log[k] = v
	}
	return h.log
}
