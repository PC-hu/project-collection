package app.pocket;

import java.io.*;
import java.net.URL;
import java.nio.*;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;

/** A user-owned HTTPS speech gateway. Raw PCM contract avoids media parsers and files. */
final class SpeechGateway {
    static final String PCM = "audio/L16;rate=16000;channels=1";
    static final int MAX_REQUEST = 15 * 16000 * 2, MAX_REPLY = 30 * 16000 * 2;
    final URL url;
    private final String token;
    SpeechGateway(String address,String secret) throws Exception {
        url = new URL(address); token = secret;
        if (!"https".equals(url.getProtocol()) || url.getHost().isEmpty() || url.getUserInfo()!=null
                || url.getQuery()!=null || url.getRef()!=null || token.indexOf('\n')>=0 || token.indexOf('\r')>=0)
            throw new IOException("Invalid gateway");
    }
    String transcribe(byte[] pcm,int length) throws IOException {
        if (length<=0 || length>pcm.length || length>MAX_REQUEST || length%2!=0) throw new IOException("Invalid recording");
        return new String(post(PCM,pcm,length,"text/plain",16000),StandardCharsets.UTF_8);
    }
    byte[] synthesize(String text) throws IOException {
        byte[] request = text.getBytes(StandardCharsets.UTF_8);
        if (request.length==0 || request.length>16384) throw new IOException("Invalid text");
        byte[] pcm = post("text/plain; charset=utf-8",request,request.length,PCM,MAX_REPLY);
        if (pcm.length%2!=0) throw new IOException("Invalid speech data");
        return pcm;
    }
    private byte[] post(String content,byte[] body,int size,String accept,int limit) throws IOException {
        HttpsURLConnection c=(HttpsURLConnection)url.openConnection();
        try {
            c.setInstanceFollowRedirects(false); c.setConnectTimeout(8000); c.setReadTimeout(15000);
            c.setRequestMethod("POST"); c.setUseCaches(false); c.setDoOutput(true);
            if (!token.isEmpty()) c.setRequestProperty("Authorization","Bearer "+token);
            c.setRequestProperty("Content-Type",content); c.setRequestProperty("Accept",accept);
            c.setFixedLengthStreamingMode(size);
            try(OutputStream out=c.getOutputStream()) { out.write(body,0,size); }
            if(c.getResponseCode()!=200) throw new IOException("Gateway refused request");
            String type=c.getContentType();
            if(type==null || !(accept.equalsIgnoreCase(type) || ("text/plain".equals(accept) && type.toLowerCase(java.util.Locale.ROOT).startsWith("text/plain;"))))
                throw new IOException("Unexpected response type");
            try(InputStream in=c.getInputStream()) {
                ByteArrayOutputStream result=new ByteArrayOutputStream(); byte[] part=new byte[4096]; int n;
                while ((n=in.read(part))!=-1) {
                    if(result.size()+n>limit) throw new IOException("Response too large");
                    result.write(part,0,n);
                }
                if(result.size()==0) throw new IOException("Empty response");
                return result.toByteArray();
            }
        } finally { c.disconnect(); }
    }
}
