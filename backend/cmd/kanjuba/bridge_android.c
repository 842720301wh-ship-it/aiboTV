#include <jni.h>
#include "_cgo_export.h"

JNIEXPORT void JNICALL Java_cn_kanjuba_app_MainActivity_startServer(JNIEnv *env, jobject activity, jstring dir) {
    const char *path = (*env)->GetStringUTFChars(env, dir, NULL);
    if (!path) return;
    StartKanjuba((char *)path);
    (*env)->ReleaseStringUTFChars(env, dir, path);
}
