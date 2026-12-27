package cn.kanjuba.app;

import android.app.Activity;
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
    private native void startServer();
    private WebView browser;
    private FrameLayout root;
    private View full;
    private WebChromeClient.CustomViewCallback callback;
    private int retries;
    private static final String HOME="http://127.0.0.1:17628/";

    public void onCreate(Bundle state) {
        super.onCreate(state);
        startServer();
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
            public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){
                Uri uri=r.getUrl();
                if(!r.isForMainFrame())return true;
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
            public void onShowCustomView(View view,CustomViewCallback cb){
                full=view;
                callback=cb;
                root.addView(view,-1,-1);
                view.setSystemUiVisibility(5894);
            }
            public void onHideCustomView(){exitVideo();}
        });
        browser.loadUrl(HOME);
    }
    private void toast(String msg){Toast.makeText(this,msg,Toast.LENGTH_SHORT).show();}
    protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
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
        callback.onCustomViewHidden();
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
    protected void onDestroy(){root.removeAllViews();browser.destroy();super.onDestroy();}
}
