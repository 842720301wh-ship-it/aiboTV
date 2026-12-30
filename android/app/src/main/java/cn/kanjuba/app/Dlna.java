package cn.kanjuba.app;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import javax.xml.parsers.DocumentBuilderFactory;
import org.w3c.dom.*;

final class Dlna {
    private static final String AV = "urn:schemas-upnp-org:service:AVTransport:";
    final String name, service;
    private final URL endpoint;

    Dlna(String name, String service, URL endpoint) {
        this.name = name;
        this.service = service;
        this.endpoint = endpoint;
    }

    // Only contact the LAN address that actually sent the SSDP reply.
    private static URL checked(URL url, InetAddress sender) throws IOException {
        if (!"http".equals(url.getProtocol()) || url.getUserInfo()!=null ||
            !sender.getHostAddress().equals(url.getHost())) throw new IOException();
        return url;
    }

    static List<Dlna> discover() throws IOException {
        Map<URL,InetAddress> replies = new LinkedHashMap<>();
        try (DatagramSocket socket = new DatagramSocket()) {
            InetAddress group = InetAddress.getByName("239.255.255.250");
            for (String target : new String[]{"urn:schemas-upnp-org:device:MediaRenderer:1", AV+"1", "ssdp:all"}) {
                byte[] data = ("M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: \"ssdp:discover\"\r\nMX: 2\r\nST: "+target+"\r\n\r\n").getBytes(StandardCharsets.US_ASCII);
                socket.send(new DatagramPacket(data,data.length,group,1900));
            }
            socket.setSoTimeout(300);
            long deadline = System.nanoTime()+2700000000L;
            while (System.nanoTime()<deadline && replies.size()<24) {
                DatagramPacket packet = new DatagramPacket(new byte[8192],8192);
                try { socket.receive(packet); } catch (SocketTimeoutException e) { continue; }
                InetAddress sender = packet.getAddress();
                if (!sender.isSiteLocalAddress() && !sender.isLinkLocalAddress()) continue;
                String reply = new String(packet.getData(),0,packet.getLength(),StandardCharsets.UTF_8);
                if (!reply.toLowerCase(Locale.ROOT).matches("(?s).*(mediarenderer|avtransport).*")) continue;
                for (String header : reply.split("\n")) {
                    if (header.regionMatches(true,0,"location:",0,9)) {
                        try { replies.put(checked(new URL(header.substring(9).trim()),sender),sender); }
                        catch (IOException ignored) {}
                    }
                }
            }
        }
        List<Dlna> result = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (Map.Entry<URL,InetAddress> entry : replies.entrySet()) {
            try {
                URL location = entry.getKey();
                Document doc = request(location,null,null);
                String base = field(doc,"URLBase");
                URL root = base.isEmpty()?location:checked(new URL(base),entry.getValue());
                NodeList services = doc.getElementsByTagNameNS("*","service");
                for (int i=0;i<services.getLength();i++) {
                    Element s = (Element)services.item(i);
                    String type = text(s.getElementsByTagNameNS("*","serviceType"));
                    String path = text(s.getElementsByTagNameNS("*","controlURL"));
                    if (!type.matches(AV+"[0-9]+") || path.isEmpty()) continue;
                    URL url = checked(new URL(root,path),entry.getValue());
                    String name = field(doc,"friendlyName");
                    if (seen.add(url.toString())) result.add(new Dlna(name.isEmpty()?url.getHost():name,type,url));
                    break;
                }
            } catch (Exception ignored) {}
        }
        return result;
    }

    static String field(Document doc,String key) {
        return text(doc.getElementsByTagNameNS("*",key));
    }
    private static String text(NodeList nodes) {
        return nodes.getLength()==0?"":nodes.item(0).getTextContent().trim();
    }
    private static Document request(URL url,String action,String body) throws Exception {
        HttpURLConnection http = (HttpURLConnection)url.openConnection(Proxy.NO_PROXY);
        try {
            http.setInstanceFollowRedirects(false);
            http.setConnectTimeout(1600);
            http.setReadTimeout(action==null?1800:4500);
            if (action!=null) {
                http.setDoOutput(true);
                http.setRequestMethod("POST");
                http.setRequestProperty("Content-Type","text/xml; charset=\"utf-8\"");
                http.setRequestProperty("SOAPAction","\""+action+"\"");
                byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                http.setFixedLengthStreamingMode(bytes.length);
                try (OutputStream out = http.getOutputStream()) { out.write(bytes); }
            }
            if (http.getResponseCode()!=200) throw new IOException();
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            try (InputStream in = http.getInputStream()) {
                byte[] buf = new byte[4096];
                for (int n;(n=in.read(buf))!=-1;) {
                    if (bytes.size()+n>524288) throw new IOException();
                    bytes.write(buf,0,n);
                }
            }
            String xml = bytes.toString("UTF-8");
            if (xml.contains("<!DOCTYPE") || xml.contains("<!ENTITY")) throw new IOException();
            DocumentBuilderFactory f = DocumentBuilderFactory.newInstance();
            f.setNamespaceAware(true);
            org.xml.sax.InputSource input = new org.xml.sax.InputSource(new StringReader(xml));
            Document doc = f.newDocumentBuilder().parse(input);
            if (doc.getElementsByTagNameNS("*","Fault").getLength()>0) throw new IOException();
            return doc;
        } finally { http.disconnect(); }
    }
    private Document call(String action,String args) throws Exception {
        return request(endpoint,service+"#"+action,
            "<?xml version=\"1.0\" encoding=\"utf-8\"?><s:Envelope xmlns:s=\"http://schemas.xmlsoap.org/soap/envelope/\" s:encodingStyle=\"http://schemas.xmlsoap.org/soap/encoding/\"><s:Body><u:"+action+" xmlns:u=\""+service+"\"><InstanceID>0</InstanceID>"+args+"</u:"+action+"></s:Body></s:Envelope>");
    }
    private static String escape(String s) {
        return s.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;").replace("\"","&quot;");
    }
    void load(String media,String title) throws Exception {
        URL url = new URL(media);
        if (!url.getProtocol().matches("https?") || url.getHost().isEmpty() || url.getUserInfo()!=null) throw new IOException();
        String mime = media.toLowerCase(Locale.ROOT).contains(".m3u8")?"application/vnd.apple.mpegurl":"video/mp4";
        String uri = escape(media);
        String meta = "<DIDL-Lite xmlns=\"urn:schemas-upnp-org:metadata-1-0/DIDL-Lite/\" xmlns:dc=\"http://purl.org/dc/elements/1.1/\" xmlns:upnp=\"urn:schemas-upnp-org:metadata-1-0/upnp/\"><item id=\"0\" parentID=\"-1\" restricted=\"1\"><dc:title>"+escape(title)+"</dc:title><upnp:class>object.item.videoItem</upnp:class><res protocolInfo=\"http-get:*:"+mime+":*\">"+uri+"</res></item></DIDL-Lite>";
        String args = "<CurrentURI>"+uri+"</CurrentURI><CurrentURIMetaData>";
        try { call("SetAVTransportURI",args+escape(meta)+"</CurrentURIMetaData>"); }
        catch (IOException e) { call("SetAVTransportURI",args+"</CurrentURIMetaData>"); }
        play();
    }
    void play() throws Exception { call("Play","<Speed>1</Speed>"); }
    void pause() throws Exception { call("Pause",""); }
    void stop() throws Exception { call("Stop",""); }
    void seek(int seconds) throws Exception {
        int t = Math.max(0,seconds);
        call("Seek","<Unit>REL_TIME</Unit><Target>"+String.format(Locale.US,"%02d:%02d:%02d",t/3600,t/60%60,t%60)+"</Target>");
    }
    Document position() throws Exception { return call("GetPositionInfo",""); }
    String state() throws Exception { return field(call("GetTransportInfo",""),"CurrentTransportState"); }
}
