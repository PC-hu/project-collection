package app.pocket;
import com.sun.net.httpserver.*;
import javax.net.ssl.*;
import java.io.*;
import java.net.*;
import java.security.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;

public final class SpeechGatewayTest {
    public static void main(String[] args) throws Exception {
        char[] password="local-test-only".toCharArray();
        KeyStore ks=KeyStore.getInstance("PKCS12");
        try(InputStream in=new FileInputStream(args[0])) {ks.load(in,password);}
        KeyManagerFactory keys=KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm()); keys.init(ks,password);
        TrustManagerFactory trust=TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm()); trust.init(ks);
        SSLContext tls=SSLContext.getInstance("TLS"); tls.init(keys.getKeyManagers(),trust.getTrustManagers(),null);
        HttpsURLConnection.setDefaultSSLSocketFactory(tls.getSocketFactory());
        HttpsServer server=HttpsServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.setHttpsConfigurator(new HttpsConfigurator(tls));
        byte[] clip={0,1,0,2};
        AtomicInteger count=new AtomicInteger();
        server.createContext("/",exchange-> {
            count.incrementAndGet();
            byte[] body=exchange.getRequestBody().readAllBytes();
            boolean stt=exchange.getRequestURI().getPath().equals("/stt");
            boolean ok="Bearer fixture".equals(exchange.getRequestHeaders().getFirst("Authorization"))
                && (stt?Arrays.equals(body,clip):"Say hello".equals(new String(body,"UTF-8")));
            exchange.getResponseHeaders().set("Content-Type",stt?"text/plain":SpeechGateway.PCM);
            byte[] result=stt?"sample transcript".getBytes("UTF-8"):clip;
            exchange.sendResponseHeaders(ok?200:403,result.length);
            try(OutputStream out=exchange.getResponseBody()){out.write(result);}
        });
        server.start();
        try {
            String base="https://localhost:"+server.getAddress().getPort();
            SpeechGateway stt=new SpeechGateway(base+"/stt","fixture");
            if(!stt.transcribe(clip,4).equals("sample transcript"))throw new AssertionError();
            if(!Arrays.equals(new SpeechGateway(base+"/tts","fixture").synthesize("Say hello"),clip))throw new AssertionError();
            try{stt.transcribe(clip,5);throw new AssertionError();}catch(IOException expected){}
            try{new SpeechGateway(base+"/stt","bad").transcribe(clip,4);throw new AssertionError();}catch(IOException expected){}
            try{new SpeechGateway("http://localhost","");throw new AssertionError();}catch(IOException expected){}
            if(count.get()!=3)throw new AssertionError("Unexpected request");
            System.out.println("PASS TLS fake STT/TTS, bounds, auth failure, HTTPS requirement");
        } finally{server.stop(0);}
    }
}
