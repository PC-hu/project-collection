package app.pocket;

import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONObject;
import org.json.JSONArray;

/** OpenAI-compatible, text-only gateway. Credentials live for one request. */
final class Gateway implements Model {
    private final URL endpoint;
    private final String token, model;
    Gateway(URL endpoint, String token, String model) {
        this.endpoint = endpoint; this.token = token; this.model = model;
    }
    public Reply answer(String text) {
        HttpsURLConnection connection = null;
        try {
            connection = (HttpsURLConnection) endpoint.openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(8000); connection.setReadTimeout(20000);
            connection.setUseCaches(false); connection.setRequestMethod("POST"); connection.setDoOutput(true);
            connection.setRequestProperty("Content-Type","application/json");
            connection.setRequestProperty("Authorization","Bearer " + token);
            JSONArray messages = new JSONArray()
                .put(new JSONObject().put("role","system").put("content","Give a brief explanation in at most three sentences."))
                .put(new JSONObject().put("role","user").put("content",text));
            byte[] body = new JSONObject().put("model",model).put("messages",messages)
                .put("max_tokens",200).toString().getBytes(StandardCharsets.UTF_8);
            connection.setFixedLengthStreamingMode(body.length);
            try (OutputStream out = connection.getOutputStream()) { out.write(body); }
            int code = connection.getResponseCode();
            if (code != 200) return new Reply("Provider returned HTTP " + code + ".", null);
            try (InputStream in = connection.getInputStream()) {
                ByteArrayOutputStream buf = new ByteArrayOutputStream();
                byte[] bytes = new byte[2048];
                int count;
                while ((count = in.read(bytes)) != -1) {
                    if (buf.size() + count > 65536) throw new IOException();
                    buf.write(bytes,0,count);
                }
                String reply = new JSONObject(buf.toString("UTF-8")).getJSONArray("choices")
                    .getJSONObject(0).getJSONObject("message").getString("content");
                return new Reply(reply,null);
            }
        } catch (Exception e) { return new Reply("Provider request failed. Check the endpoint and connectivity.",null); }
        finally { if (connection != null) connection.disconnect(); }
    }
}
