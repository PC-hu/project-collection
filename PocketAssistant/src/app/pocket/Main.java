package app.pocket;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputFilter;
import android.view.*;
import android.widget.*;
import java.util.*;
import java.util.concurrent.*;

public final class Main extends Activity {
    private final Model model = new LocalModel();
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private Input mic;
    private Output speaker;
    private Memory memory;
    private SpeechActions speech;
    private TextView status, answer;
    private EditText prompt;
    private LinearLayout page;
    private String exportText;
    private boolean foreground, transcribeOnWake;
    private static final int TREE = 41, EXPORT = 42, MIC = 43;
    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        ScrollView scroll = new ScrollView(this);
        page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setPadding(dp(20), dp(16), dp(20), dp(24));
        page.setOnApplyWindowInsetsListener((v, insets) -> {
            v.setPadding(dp(20), dp(16)+insets.getSystemWindowInsetTop(), dp(20), dp(24)+insets.getSystemWindowInsetBottom());
            return insets;
        });
        scroll.addView(page); setContentView(scroll);
        label("Pocket Assistant", 30);
        label("Type a request or tap Talk for up to 15 seconds of on-device speech. Use Talk where others agree to be heard.", 16);
        prompt = new EditText(this);
        prompt.setHint("Explain memory, task …, or note …");
        prompt.setSaveEnabled(false);
        prompt.setImeOptions(android.view.inputmethod.EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING);
        prompt.setFilters(new InputFilter[]{new InputFilter.LengthFilter(4000)});
        page.addView(prompt);
        LinearLayout controls = row();
        button(controls, "Talk", this::talk); button(controls, "Stop", () -> { stopAudio(); status.setText("Stopped"); });
        button(controls, "Send", this::send);
        status = label("Microphone idle", 14);
        button(page, "Hands-free session…", this::handsFree);
        answer = label("", 19);
        button(page, "Ask online…", this::online);
        button(page, "Read reply aloud", () -> {
            stopAudio();
            if (answer.length() == 0 || !speaker.say(answer.getText().toString())) status.setText("A reply and an installed offline English voice are required.");
            else status.setText("Reading reply aloud");
        });
        speech = new SpeechActions(this,io,msg -> status.setText(msg),words -> { prompt.setText(words); status.setText("Review the transcript, then tap Send."); });
        button(page,"Speech gateway…",() -> {
            stopAudio();
            new AlertDialog.Builder(this).setTitle("One-request speech provider").setItems(new String[]{"Transcribe a new clip","Speak the displayed reply"},(d,w)->{
                if (w==0 && checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED) { requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO},MIC); return; }
                if(w==1 && answer.length()==0) { status.setText("Send a question first."); return; }
                speech.configure(w==0,answer.getText().toString());
            }).show();
        });
        label("Memory", 23);
        label("Choose a local folder for private storage. A cloud folder may sync approved items.", 15);
        button(page, "Choose memory folder", () -> startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE), TREE));
        button(page, "Open saved items", this::browse);
        mic = new LocalInput(this); speaker = new LocalOutput(this);
        String saved = getPreferences(0).getString("folder", null);
        if (saved != null) memory = new Folder(getContentResolver(), Uri.parse(saved));
    }
    private TextView label(String s, int size) {
        TextView v = new TextView(this); v.setText(s); v.setTextSize(size);
        v.setTextColor(Color.rgb(29,55,48)); v.setPadding(0,dp(6),0,dp(6)); page.addView(v); return v;
    }
    private LinearLayout row() { LinearLayout v = new LinearLayout(this); page.addView(v); return v; }
    private void button(LinearLayout parent, String title, Runnable action) {
        Button b = new Button(this); b.setText(title); b.setAllCaps(false); parent.addView(b);
        b.setOnClickListener(v -> action.run());
    }
    private void stopAudio() {
        if (speech!=null) speech.cancel();
        WakeService.session.cancel(); stopService(new Intent(this,WakeService.class));
        mic.cancel(); speaker.stop();
    }
    private void handsFree() {
        stopAudio(); WakeService.channel(this);
        java.util.ArrayList<String> missing = new java.util.ArrayList<>();
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED)
            missing.add(Manifest.permission.RECORD_AUDIO);
        if (android.os.Build.VERSION.SDK_INT>=33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)
            missing.add(Manifest.permission.POST_NOTIFICATIONS);
        if (!missing.isEmpty()) { requestPermissions(missing.toArray(new String[0]),44); return; }
        if (!WakeService.allowed(this)) { status.setText("Enable the microphone session notification in Android Settings first."); return; }
        CheckBox transcribe = new CheckBox(this);
        transcribe.setText("After the phrase, listen on device for one request");
        transcribe.setEnabled(android.os.Build.VERSION.SDK_INT>=31);
        new AlertDialog.Builder(this).setTitle("Start local wake detection?")
            .setMessage("Say “oh mighty computer”, then pause. The microphone stays on for up to five minutes while this screen is open. Use only where others agree. Stop here or from the notification. No ambient audio is saved or sent.")
            .setView(transcribe).setNegativeButton("Cancel",null).setPositiveButton("Start",(d,w) -> {
                if (!foreground) return;
                transcribeOnWake = transcribe.isChecked();
                long ticket = WakeService.session.begin();
                try {
                    startForegroundService(new Intent(this,WakeService.class).putExtra("ticket",ticket));
                    status.setText("Starting local microphone session…");
                } catch (RuntimeException e) { WakeService.session.finish(ticket); status.setText("Microphone session unavailable."); }
            }).show();
    }
    private void talk() {
        stopAudio();
        if (android.os.Build.VERSION.SDK_INT < 31) { status.setText("On-device recognition needs Android 12 or later. Type your request."); return; }
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MIC); return;
        }
        speaker.stop();
        mic.start(words -> { prompt.setText(words); status.setText("Review your words, then tap Send."); }, msg -> status.setText(msg));
    }
    @Override public void onRequestPermissionsResult(int req, String[] p, int[] grants) {
        super.onRequestPermissionsResult(req,p,grants);
        if (req == 44) status.setText("Tap Hands-free session to review permissions and start.");
        if (req == MIC) status.setText(grants.length > 0 && grants[0] == PackageManager.PERMISSION_GRANTED
            ? "Microphone permission granted. Tap Talk to begin." : "Microphone unavailable. Type your request.");
    }
    private void online() {
        stopAudio();
        String text = prompt.getText().toString().trim();
        if (text.isEmpty()) { prompt.setError("Enter a question first"); return; }
        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL); form.setPadding(dp(20),0,dp(20),0);
        EditText endpoint = field(form,"HTTPS chat completions URL");
        EditText name = field(form,"Model name");
        EditText token = field(form,"One-request gateway token");
        token.setInputType(129);
        new AlertDialog.Builder(this).setTitle("Use a model provider once?")
            .setMessage("Use a trusted OpenAI-compatible endpoint. The provider receives this text and your token and may charge you.\n\n" + text)
            .setView(form).setNegativeButton("Cancel",null).setPositiveButton("Review",(a,b) -> {
                try {
                    java.net.URL url = new java.net.URL(endpoint.getText().toString().trim());
                    if (!url.getProtocol().equals("https") || url.getHost().isEmpty() || url.getUserInfo()!=null
                        || url.getQuery()!=null || url.getRef()!=null || name.length()==0 || token.length()==0)
                        throw new IllegalArgumentException();
                    Model remote = new Gateway(url,token.getText().toString(),name.getText().toString().trim());
                    new AlertDialog.Builder(this).setTitle("Send to " + url.getHost() + "?")
                        .setMessage(url.toString() + "\n\n" + text).setNegativeButton("Cancel",null)
                        .setPositiveButton("Send once",(d,w) -> {
                            status.setText("Contacting provider…");
                            work(() -> remote.answer(text), reply -> { answer.setText(reply.text); status.setText("Online request finished"); });
                        }).show();
                } catch (Exception e) { status.setText("Enter an HTTPS endpoint, model and token."); }
            }).show();
    }
    private EditText field(LinearLayout form,String hint) {
        EditText field = new EditText(this); field.setSingleLine(); field.setHint(hint);
        field.setSaveEnabled(false); field.setImportantForAutofill(android.view.View.IMPORTANT_FOR_AUTOFILL_NO);
        field.setImeOptions(android.view.inputmethod.EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING);
        form.addView(field); return field;
    }
    private void send() {
        stopAudio(); status.setText("Microphone idle");
        if (prompt.getText().toString().trim().isEmpty()) { prompt.setError("Enter a request"); return; }
        Reply reply = model.answer(prompt.getText().toString());
        answer.setText(reply.text);
        if (reply.kind == null) return;
        Memory target = memory;
        if (target == null) { status.setText("Choose a memory folder, then send again to save."); return; }
        new AlertDialog.Builder(this).setTitle("Save " + reply.kind + "?").setMessage(reply.text)
            .setNegativeButton("Cancel", null).setPositiveButton("Save", (d,w) -> work(() -> {
                target.save(reply.kind, reply.text); return "Saved " + reply.kind;
            }, msg -> status.setText(msg))).show();
    }
    private <T> void work(Callable<T> operation, java.util.function.Consumer<T> complete) {
        io.execute(() -> {
            try {
                T value = operation.call();
                runOnUiThread(() -> { if (foreground) complete.accept(value); });
            } catch (Exception e) {
                runOnUiThread(() -> { if (foreground) status.setText("Storage operation failed. Check the folder grant and free space."); });
            }
        });
    }
    private void browse() {
        Memory source = memory;
        if (source == null) { status.setText("Choose a folder first."); return; }
        work(source::list, items -> {
            if (items.isEmpty()) { status.setText("No saved items in this folder."); return; }
            String[] names = new String[items.size()];
            for (int i=0; i<names.length; i++) names[i] = items.get(i).name.substring(7,20);
            new AlertDialog.Builder(this).setTitle("Saved items").setItems(names, (d,i) -> {
                Item item = items.get(i);
                work(() -> source.read(item), body -> new AlertDialog.Builder(this).setTitle(item.name.substring(7,11)).setMessage(body)
                    .setNegativeButton("Close",null).setNeutralButton("Delete",(a,b) -> new AlertDialog.Builder(this)
                        .setTitle("Delete this item?").setMessage(body).setNegativeButton("Cancel",null)
                        .setPositiveButton("Delete",(x,y) -> work(() -> { source.delete(item); return "Item deleted"; }, status::setText)).show())
                    .setPositiveButton("Export",(a,b) -> {
                        exportText = body;
                        startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                            .setType("text/plain").putExtra(Intent.EXTRA_TITLE,"assistant-item.txt"), EXPORT);
                    }).show());
            }).show();
        });
    }
    @Override protected void onActivityResult(int req,int code,Intent data) {
        super.onActivityResult(req,code,data);
        String pending = exportText; exportText = null;
        if (code != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        if (req == TREE) {
            try {
                int flags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
                getContentResolver().takePersistableUriPermission(uri, flags);
                String previous = getPreferences(0).getString("folder",null);
                getPreferences(0).edit().putString("folder",uri.toString()).apply();
                memory = new Folder(getContentResolver(),uri); status.setText("Memory folder selected");
                if (previous != null && !previous.equals(uri.toString()))
                    getContentResolver().releasePersistableUriPermission(Uri.parse(previous),flags);
            } catch (SecurityException e) { status.setText("Check folder permission, then select the folder again."); }
        } else if (req == EXPORT && pending != null) {
            work(() -> { Folder.write(getContentResolver(),uri,pending); return "Item exported"; }, status::setText);
        } else if (req == EXPORT) status.setText("Reopen the item to export it again.");
    }
    @Override protected void onResume() { super.onResume(); foreground = true;
        WakeService.listener = (message,hit) -> {
            status.setText(message);
            if (hit && foreground && transcribeOnWake) talk();
        };
    }
    @Override protected void onPause() { foreground = false; WakeService.listener = null; stopAudio(); status.setText("Microphone idle"); super.onPause(); }
    @Override protected void onDestroy() { speaker.close(); io.shutdown(); super.onDestroy(); }
}
