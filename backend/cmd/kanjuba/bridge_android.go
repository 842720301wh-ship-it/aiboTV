package main

import "C"
import (
	"kanjuba/backend/internal/updates"
	"sync"
)

var start sync.Once

//export StartKanjuba
func StartKanjuba(path *C.char) {
	start.Do(func() { updates.AndroidCache = C.GoString(path); go main() })
}
