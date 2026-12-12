package app.pocket;

import android.app.*;
import android.media.*;
import android.os.SystemClock;
import android.widget.*;
import java.nio.*;
import java.util.Arrays;
import java.util.concurrent.ExecutorService;
import java.util.function.Consumer;

/** Separate deliberate speech actions. The keyword service cannot reach this adapter. */
final class SpeechActions {
    private final Activity host;
    private final ExecutorService io;
    private final Consumer<String> status, draft;
    private volatile long generation;
    private volatile boolean finishClip;
    private AudioTrack playback;
    private AlertDialog dialog;
    private byte[] pendingClip;
    SpeechActions(Activity host,ExecutorService io,Consumer<String> status,Consumer<String> draft) {
        this.host=host; this.io=io; this.status=status; this.draft=draft;
    }
    void cancel() {
        generation++;
        if(pendingClip!=null) { Arrays.fill(pendingClip,(byte)0); pendingClip=null; }
        if(dialog!=null) { dialog.dismiss(); dialog=null; }
        if(playback!=null) { playback.release(); playback=null; }
    }
    private void show(AlertDialog.Builder builder) { dialog=builder.show(); }
    void configure(boolean input,String reply) {
        long id=++generation;
        LinearLayout form=new LinearLayout(host); form.setOrientation(LinearLayout.VERTICAL);
        EditText address=new EditText(host); address.setHint("Trusted HTTPS speech endpoint"); address.setSingleLine();
        EditText token=new EditText(host); token.setHint("Optional one-request token"); token.setSingleLine(); token.setInputType(129);
        token.setImportantForAutofill(android.view.View.IMPORTANT_FOR_AUTOFILL_NO);
        token.setImeOptions(android.view.inputmethod.EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING);
        address.setSaveEnabled(false); token.setSaveEnabled(false); form.addView(address); form.addView(token);
        show(new AlertDialog.Builder(host).setTitle(input?"Record one request":"Send reply for synthesis?")
            .setMessage(input?"Tap Record to capture up to 15 seconds. After recording, review the destination before sending.":"Your gateway will receive this reply and token and may charge you.\n\n"+reply)
            .setView(form).setNegativeButton("Cancel",null).setPositiveButton(input?"Record":"Review",(d,w)->{
                try {
                    SpeechGateway gateway=new SpeechGateway(address.getText().toString().trim(),token.getText().toString());
                    if(input) record(id,gateway);
                    else show(new AlertDialog.Builder(host).setTitle("Send reply to "+gateway.url.getHost()+"?")
                        .setMessage(gateway.url+"\n\n"+reply).setNegativeButton("Cancel",null)
                        .setPositiveButton("Send once",(a,b)->io.execute(()->{
                            try { byte[] bytes=gateway.synthesize(reply); host.runOnUiThread(()->{ if(generation==id) play(bytes); }); }
                            catch(Exception e) { failed(id); }
                        })));
                } catch(Exception e) { status.accept("Enter a valid trusted HTTPS URL."); }
            }));
    }
    private void failed(long id) { host.runOnUiThread(()->{ if(generation==id) { if(dialog!=null) dialog.dismiss(); status.accept("Speech provider unavailable. Type or use on-device speech."); } }); }
    private void record(long id,SpeechGateway gateway) {
        finishClip=false;
        show(new AlertDialog.Builder(host).setTitle("Recording your request")
            .setMessage("Only this clip can be sent. Finish or discard it.")
            .setCancelable(false).setNegativeButton("Discard",(d,w)->cancel()).setPositiveButton("Finish",(d,w)->finishClip=true));
        io.execute(()->{
            byte[] bytes=new byte[SpeechGateway.MAX_REQUEST];
            ByteBuffer pcm=ByteBuffer.wrap(bytes).order(ByteOrder.BIG_ENDIAN);
            short[] frame=new short[1600];
            AudioRecord mic=null;
            try {
                int min=AudioRecord.getMinBufferSize(16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT);
                if(generation!=id) return;
                if(min<=0 || min>64000) throw new IllegalStateException();
                mic=new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION,16000,AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,Math.max(6400,min));
                mic.startRecording();
                long until=SystemClock.elapsedRealtime()+15000;
                while(generation==id && !finishClip && pcm.remaining()>=2 && SystemClock.elapsedRealtime()<until) {
                    int n=mic.read(frame,0,Math.min(frame.length,pcm.remaining()/2),AudioRecord.READ_NON_BLOCKING);
                    if(n<0) throw new IllegalStateException();
                    for(int j=0;j<n;j++) pcm.putShort(frame[j]);
                    if(n==0) SystemClock.sleep(40);
                }
            } catch(Exception e) { Arrays.fill(bytes,(byte)0); failed(id); return; }
            finally { Arrays.fill(frame,(short)0); if(mic!=null) mic.release(); }
            host.runOnUiThread(()->{
                if(generation!=id) { Arrays.fill(bytes,(byte)0); return; }
                dialog.dismiss();
                if(pcm.position()==0) { status.accept("No request audio captured."); return; }
                pendingClip=bytes;
                AlertDialog review=new AlertDialog.Builder(host).setTitle("Send this clip?")
                    .setMessage(String.format(java.util.Locale.ROOT,"%.1f seconds of request audio and the token will go to %s. Charges may apply.",pcm.position()/32000.0,gateway.url))
                    .setNegativeButton("Discard",(d,w)->cancel())
                    .setPositiveButton("Send once",(d,w)->{ pendingClip=null; io.execute(()->{
                        try { if(generation!=id)return; String text=gateway.transcribe(bytes,pcm.position());
                            host.runOnUiThread(()->{if(generation==id)draft.accept(text);});
                        } catch(Exception e){failed(id);} finally {Arrays.fill(bytes,(byte)0);}
                    }); }).create();
                review.setOnCancelListener(d->cancel()); dialog=review; review.show();
            });
        });
    }
    private void play(byte[] bytes) {
        try {
            short[] samples=new short[bytes.length/2];
            ByteBuffer.wrap(bytes).order(ByteOrder.BIG_ENDIAN).asShortBuffer().get(samples);
            playback=new AudioTrack(AudioManager.STREAM_MUSIC,16000,AudioFormat.CHANNEL_OUT_MONO,AudioFormat.ENCODING_PCM_16BIT,
                Math.max(bytes.length,AudioTrack.getMinBufferSize(16000,AudioFormat.CHANNEL_OUT_MONO,AudioFormat.ENCODING_PCM_16BIT)),AudioTrack.MODE_STATIC);
            if(playback.write(samples,0,samples.length)!=samples.length) throw new IllegalStateException();
            playback.play(); status.accept("Playing provider reply");
        } catch(RuntimeException e){cancel();status.accept("Playback unavailable.");}
    }
}
