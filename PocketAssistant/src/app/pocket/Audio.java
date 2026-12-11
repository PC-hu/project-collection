package app.pocket;

import android.content.*;
import android.os.*;
import android.speech.*;
import android.speech.tts.*;
import java.util.*;
import java.util.function.Consumer;

interface Input { void start(Consumer<String> result, Consumer<String> status); void cancel(); }
interface Output { boolean say(String text); void stop(); void close(); }

final class LocalInput implements Input {
    final Context context;
    final Handler timer = new Handler(Looper.getMainLooper());
    SpeechRecognizer active;
    LocalInput(Context context) { this.context = context; }
    public void cancel() {
        timer.removeCallbacksAndMessages(null);
        SpeechRecognizer old = active;
        active = null;
        if (old != null) { old.cancel(); old.destroy(); }
    }
    public void start(Consumer<String> result, Consumer<String> status) {
        cancel();
        if (Build.VERSION.SDK_INT < 31 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(context)) {
            status.accept("On-device recognition is unavailable. Type your request."); return;
        }
        try {
            SpeechRecognizer session = SpeechRecognizer.createOnDeviceSpeechRecognizer(context);
            active = session;
            session.setRecognitionListener(new RecognitionListener() {
                public void onResults(Bundle data) {
                    if (active != session) return;
                    ArrayList<String> words = data.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    cancel();
                    if (words != null && !words.isEmpty()) result.accept(words.get(0));
                    else status.accept("No words recognized. Try typing.");
                }
                public void onError(int error) {
                    if (active == session) { cancel(); status.accept("Recognition unavailable (" + error + "). Try typing."); }
                }
                public void onReadyForSpeech(Bundle b) {}
                public void onBeginningOfSpeech() {}
                public void onRmsChanged(float f) {}
                public void onBufferReceived(byte[] b) {}
                public void onEndOfSpeech() {}
                public void onPartialResults(Bundle b) {}
                public void onEvent(int i, Bundle b) {}
            });
            Intent request = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            request.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            status.accept("Listening on device · up to 15 seconds");
            session.startListening(request);
            timer.postDelayed(() -> {
                if (active == session) { cancel(); status.accept("Listening timed out. Type or tap Talk again."); }
            }, 15000);
        } catch (RuntimeException e) { cancel(); status.accept("Recognition could not start. Try typing."); }
    }
}
final class LocalOutput implements Output {
    final TextToSpeech engine;
    boolean ready;
    LocalOutput(Context context) {
        engine = new TextToSpeech(context, code -> ready = code == TextToSpeech.SUCCESS);
    }
    public boolean say(String text) {
        if (!ready || engine.getVoices() == null) return false;
        for (Voice voice : engine.getVoices()) {
            if (!voice.isNetworkConnectionRequired() && voice.getLocale().getLanguage().equals("en")
                    && !voice.getFeatures().contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)
                    && engine.setVoice(voice) == TextToSpeech.SUCCESS)
                return engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, "reply") == TextToSpeech.SUCCESS;
        }
        return false;
    }
    public void stop() { engine.stop(); }
    public void close() { engine.shutdown(); }
}
