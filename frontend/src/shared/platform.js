const ua = navigator.userAgent;
export const mobile = /Android/i.test(ua);
export const native = ua.includes('KanjubaApp');
export const arm32 = ua.includes('KanjubaApp armeabi');
