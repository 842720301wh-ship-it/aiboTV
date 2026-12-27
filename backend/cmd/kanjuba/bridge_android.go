package main

import "C"
import "sync"
import "unsafe"

var start sync.Once

//export Java_cn_kanjuba_app_MainActivity_startServer
func Java_cn_kanjuba_app_MainActivity_startServer(env, activity unsafe.Pointer) {
	start.Do(func() { go main() })
}
