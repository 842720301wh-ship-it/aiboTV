package cn.kanjuba.app;

import android.app.Activity;
import android.content.pm.*;
import android.provider.Settings;
import java.util.Arrays;
import android.content.Intent;
import android.net.Uri;
import android.widget.Toast;
import java.io.InputStream;
import java.io.OutputStream;
import android.os.Bundle;
import android.view.*;
import android.webkit.*;
import android.widget.FrameLayout;

public class MainActivity extends Activity {
    static {System.loadLibrary("kanju");}
    private native void startServer(String cache);
    private PermissionRequest camera;
    public void onRequestPermissionsResult(int id,String[] permissions,int[] results){
        super.onRequestPermissionsResult(id,permissions,results);
        if(id==31&&camera!=null){
            if(results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED)
                camera.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            else camera.deny();
            camera=null;
        }
    }
    private final CastBridge cast = new CastBridge();
    private WebView browser;
    private FrameLayout root;
    private View full;
    private WebChromeClient.CustomViewCallback callback;
    private int orientationBeforeVideo;
    private int retries;
    private static final String HOME="http://127.0.0.1:17628/";

    public void onCreate(Bundle state) {
        super.onCreate(state);
        startServer(getCacheDir().getAbsolutePath());
        root=new FrameLayout(this);
        root.setBackgroundColor(0xff0c0e12);
        root.setOnApplyWindowInsetsListener((v,i)->{
            if(android.os.Build.VERSION.SDK_INT>=30){
                android.graphics.Insets bars=i.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(bars.left,bars.top,bars.right,bars.bottom);
                return WindowInsets.CONSUMED;
            }
            v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());
            return i.consumeSystemWindowInsets();
        });
        if ((getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
        browser=new WebView(this);
        root.addView(browser);
        setContentView(root);
        browser.setBackgroundColor(0xff0c0e12);
        WebSettings settings=browser.getSettings();
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setUserAgentString(settings.getUserAgentString()+" KanjubaApp "+android.os.Build.SUPPORTED_ABIS[0]);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        browser.setWebViewClient(new WebViewClient(){
            public void onPageFinished(WebView w,String url){
                if(url.startsWith(HOME))cast.attach(w,HOME);
            }
            public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){
                Uri uri=r.getUrl();
                if(!r.isForMainFrame())return true;
                if(uri.toString().equals(HOME+"__install_update")){
                    installUpdate();
                    return true;
                }
                if("https".equals(uri.getScheme())&&"github.com".equals(uri.getHost())&&uri.getPath().startsWith("/842720301wh-ship-it/aiboTV")){
                    try{startActivity(new Intent(Intent.ACTION_VIEW,uri));}
                    catch(Exception e){toast("未找到浏览器");}
                    return true;
                }
                if(uri.toString().equals(HOME+"about/contact.jpg?save=1")||uri.toString().equals(HOME+"about/sponsor.jpg?save=1")){
                    boolean group=uri.getLastPathSegment().equals("contact.jpg");
                    Intent save=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/jpeg");
                    save.putExtra(Intent.EXTRA_TITLE,group?"看剧吧-QQ群.jpg":"看剧吧-微信赞赏码.jpg");
                    try{startActivityForResult(save,group?11:12);}catch(Exception e){toast("未找到文件管理器");}
                    return true;
                }
                return !uri.toString().startsWith(HOME);
            }
            public void onReceivedError(WebView w,WebResourceRequest r,WebResourceError e){
                if(r.isForMainFrame()&&retries++<8)w.postDelayed(()->w.loadUrl(HOME),300);
            }
        });
        browser.setWebChromeClient(new WebChromeClient(){
            @Override public android.graphics.Bitmap getDefaultVideoPoster(){return android.graphics.Bitmap.createBitmap(1,1,android.graphics.Bitmap.Config.ARGB_8888);}
            public void onPermissionRequestCanceled(PermissionRequest r){if(camera==r)camera=null;}
            public void onPermissionRequest(PermissionRequest r){
                if(!HOME.equals(r.getOrigin().toString())||camera!=null||
                    !Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)){
                    r.deny();
                    return;
                }
                String permission=android.Manifest.permission.CAMERA;
                if(checkSelfPermission(permission)==PackageManager.PERMISSION_GRANTED)
                    r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                else{
                    camera=r;
                    requestPermissions(new String[]{permission},31);
                }
            }
            public void onShowCustomView(View view,CustomViewCallback cb){
                if(full!=null){cb.onCustomViewHidden();return;}
                orientationBeforeVideo=getRequestedOrientation();
                full=view;
                callback=cb;
                root.addView(view,-1,-1);
                view.setSystemUiVisibility(5894);
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
            }
            public void onHideCustomView(){exitVideo();}
        });
        browser.loadUrl(HOME);
    }
    private boolean checking;
    private void installUpdate(){
        if(checking)return;
        checking=true;
        new Thread(()->{
            boolean valid=false;
            try{
                PackageManager pm=getPackageManager();
                PackageInfo next=pm.getPackageArchiveInfo(UpdateProvider.file(this).getPath(),PackageManager.GET_SIGNATURES);
                PackageInfo current=pm.getPackageInfo(getPackageName(),PackageManager.GET_SIGNATURES);
                valid=next!=null&&getPackageName().equals(next.packageName)&&next.versionCode>current.versionCode
                    &&next.signatures!=null&&next.signatures.length>0&&Arrays.equals(next.signatures,current.signatures);
            }catch(Exception ignored){}
            boolean verified=valid;
            runOnUiThread(()->{
                checking=false;
                if(isFinishing()||isDestroyed())return;
                if(!verified){
                    toast("安装包无效或签名、版本不匹配");
                    browser.evaluateJavascript("window.dispatchEvent(new Event('update-invalid'))",null);
                    return;
                }
                try{
                    if(!getPackageManager().canRequestPackageInstalls()){
                        startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+getPackageName())),21);
                        return;
                    }
                    Intent install=new Intent(Intent.ACTION_VIEW).setDataAndType(UpdateProvider.URI,UpdateProvider.MIME);
                    startActivity(install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION));
                }catch(Exception e){toast("无法打开系统安装器");}
            });
        }).start();
    }
    private void toast(String msg){Toast.makeText(this,msg,Toast.LENGTH_SHORT).show();}
    protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==21){
            if(getPackageManager().canRequestPackageInstalls())installUpdate();
            else toast("未允许安装，可稍后重试");
            return;
        }
        if(result!=RESULT_OK||data==null||data.getData()==null||(request!=11&&request!=12))return;
        new Thread(()->{
            try(InputStream in=getAssets().open(request==11?"contact.jpg":"sponsor.jpg");
                OutputStream out=getContentResolver().openOutputStream(data.getData())){
                byte[] buffer=new byte[8192];
                int n;
                while((n=in.read(buffer))!=-1)out.write(buffer,0,n);
            }catch(Exception e){runOnUiThread(()->toast("保存失败"));return;}
            runOnUiThread(()->toast("图片已保存"));
        }).start();
    }
    private void exitVideo(){
        if(full==null)return;
        root.removeView(full);
        full=null;
        root.setSystemUiVisibility(0);
        setRequestedOrientation(orientationBeforeVideo);
        WebChromeClient.CustomViewCallback previous=callback;
        callback=null;
        previous.onCustomViewHidden();
    }
    public void onBackPressed(){
        if(full!=null)exitVideo();
        else if(browser.canGoBack())browser.goBack();
        else finish();
    }
    protected void onPause(){
        browser.evaluateJavascript("document.querySelector('video')?.pause()",null);
        browser.onPause();
        super.onPause();
    }
    protected void onResume(){super.onResume();browser.onResume();}
    protected void onDestroy(){cast.close();root.removeAllViews();browser.destroy();super.onDestroy();}
}



