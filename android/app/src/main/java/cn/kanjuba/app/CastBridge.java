package cn.kanjuba.app;

import android.net.Uri;
import android.net.wifi.WifiManager;
import android.webkit.*;
import java.util.*;
import java.util.concurrent.*;
import org.json.*;
import org.w3c.dom.Document;

final class CastBridge {
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private List<Dlna> devices = Collections.emptyList();
    private WebMessagePort port;

    void attach(WebView view, String origin) {
        if (port!=null) port.close();
        WebMessagePort[] channel = view.createWebMessageChannel();
        port = channel[0];
        WifiManager wifi = (WifiManager)view.getContext().getApplicationContext().getSystemService("wifi");
        port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() {
            public void onMessage(WebMessagePort source, WebMessage message) {
                executor.execute(()->{
                    JSONObject reply = new JSONObject();
                    try {
                        JSONObject req = new JSONObject(message.getData());
                        reply.put("id",req.getInt("id"));
                        dispatch(req,reply,wifi);
                        reply.put("ok",true);
                    } catch (Exception ignored) {}
                    view.post(()->{
                        if (source==port) source.postMessage(new WebMessage(reply.toString()));
                    });
                });
            }
        });
        view.postWebMessage(new WebMessage("kanjuba-dlna",new WebMessagePort[]{channel[1]}),Uri.parse(origin));
    }
    private void dispatch(JSONObject req,JSONObject reply,WifiManager wifi) throws Exception {
        String command = req.getString("command");
        if (command.equals("scan")) {
            WifiManager.MulticastLock lock = wifi.createMulticastLock("kanjuba:dlna");
            lock.acquire();
            try { devices = Dlna.discover(); }
            finally { lock.release(); }
            JSONArray names = new JSONArray();
            for (Dlna tv:devices) names.put(tv.name);
            reply.put("names",names);
            return;
        }
        Dlna tv = devices.get(req.getInt("device"));
        switch (command) {
            case "load": tv.load(req.getString("url"),req.optString("title")); break;
            case "play": tv.play(); break;
            case "pause": tv.pause(); break;
            case "stop": tv.stop(); break;
            case "seek": tv.seek(req.getInt("seconds")); break;
            case "status":
                reply.put("state",tv.state());
                try {
                    Document position = tv.position();
                    reply.put("time",Dlna.field(position,"RelTime"));
                    reply.put("duration",Dlna.field(position,"TrackDuration"));
                } catch (Exception ignored) {}
                break;
            default: throw new IllegalArgumentException();
        }
    }
    void close() {
        if (port!=null) port.close();
        port=null;
        executor.shutdownNow();
    }
}
