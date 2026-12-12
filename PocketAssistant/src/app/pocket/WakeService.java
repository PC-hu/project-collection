package app.pocket;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.media.*;
import android.os.*;
import java.io.*;
import java.util.Arrays;
import java.util.concurrent.*;

public final class WakeService extends Service {
    static final WakeSession session = new WakeSession();
    interface Listener { void event(String message, boolean activated); }
    static Listener listener; // Attached only while the owning activity is resumed.
    static final String CHANNEL = "local_keyword";
    private static final String STOP = "stop";
    private static final int NOTICE = 702;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private long ticket;
    static void channel(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL,"Local microphone session",NotificationManager.IMPORTANCE_LOW));
    }
    static boolean allowed(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel ch = nm.getNotificationChannel(CHANNEL);
        return c.checkSelfPermission(Manifest.permission.RECORD_AUDIO)==PackageManager.PERMISSION_GRANTED
            && nm.areNotificationsEnabled() && ch != null && ch.getImportance()!=NotificationManager.IMPORTANCE_NONE
            && (Build.VERSION.SDK_INT < 33 || c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED);
    }
    private Notification notice() {
        Intent stop = new Intent(this,WakeService.class).setAction(STOP).putExtra("ticket",ticket);
        PendingIntent action = PendingIntent.getService(this,0,stop,PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = new Notification.Builder(this,CHANNEL)
            .setSmallIcon(android.R.drawable.ic_btn_speak_now).setContentTitle("Pocket Assistant microphone on")
            .setContentText("Listening locally for “oh mighty computer”").setOngoing(true)
            .addAction(android.R.drawable.ic_media_pause,"Stop",action);
        if (Build.VERSION.SDK_INT>=31) b.setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE);
        return b.build();
    }
    public int onStartCommand(Intent intent,int flags,int startId) {
        long id = intent == null ? 0 : intent.getLongExtra("ticket",0);
        if (intent != null && STOP.equals(intent.getAction())) {
            if (id==ticket) finish(id,"Stopped",false);
            return START_NOT_STICKY;
        }
        ticket = id;
        try {
            startForeground(NOTICE,notice());
            if (!session.current(id) || !allowed(this)) { finish(id,"Session unavailable",false); return START_NOT_STICKY; }
            worker.execute(() -> capture(id));
        } catch (RuntimeException e) { finish(id,"Microphone service unavailable. Use Talk or type.",false); }
        return START_NOT_STICKY;
    }
    private void finish(long id,String message,boolean hit) {
        boolean deliver = session.finish(id);
        if (ticket==id) { stopForeground(STOP_FOREGROUND_REMOVE); stopSelf(); }
        if (deliver && listener!=null) listener.event(message,hit);
    }
    private File model() throws IOException {
        File root = new File(getCacheDir(),"wake-model-8f5ccb8");
        for (String dir : new String[]{"","en-us-ptm/"}) {
            File dest = new File(root,dir);
            if (!dest.isDirectory() && !dest.mkdirs()) throw new IOException();
            for (String name : getAssets().list(dir.isEmpty()?"wake":"wake/en-us-ptm")) {
                if (name.equals("en-us-ptm")) continue;
                File target = new File(dest,name);
                if (target.isFile()) continue;
                File temp = new File(dest,name+".part");
                try (InputStream in=getAssets().open("wake/"+dir+name); FileOutputStream out=new FileOutputStream(temp)) {
                    byte[] chunk=new byte[8192]; int n;
                    while ((n=in.read(chunk))!=-1) out.write(chunk,0,n);
                }
                if (!temp.renameTo(target)) throw new IOException();
            }
        }
        return root;
    }
    private void capture(long id) {
        boolean hit = false;
        String message = "Session ended";
        AudioRecord recorder = null;
        short[] frame = new short[Keyword.FRAME];
        try (Keyword keyword = new Keyword(model())) {
            if (!session.current(id)) return;
            int min = AudioRecord.getMinBufferSize(16000,AudioFormat.CHANNEL_IN_MONO,AudioFormat.ENCODING_PCM_16BIT);
            if (min<=0 || min>64000) throw new IllegalStateException();
            recorder = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION,16000,AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT,Math.max(min,6400));
            recorder.startRecording();
            if (recorder.getRecordingState()!=AudioRecord.RECORDSTATE_RECORDING) throw new IllegalStateException();
            main.post(() -> { if(session.current(id) && listener!=null) listener.event("Listening locally · say “oh mighty computer”",false); });
            long until = SystemClock.elapsedRealtime()+300000;
            long lastCheck = 0;
            while (session.current(id) && SystemClock.elapsedRealtime()<until) {
                long now = SystemClock.elapsedRealtime();
                if (now-lastCheck>=500) {
                    if (!allowed(this)) { message="Microphone or notification permission unavailable"; break; }
                    lastCheck=now;
                }
                int n = recorder.read(frame,0,frame.length,AudioRecord.READ_NON_BLOCKING);
                if (n<0) throw new IllegalStateException();
                if (n==0) { SystemClock.sleep(40); continue; }
                if (keyword.accept(frame,n)) { hit=true; message="Wake phrase detected"; break; }
            }
        } catch (IOException | RuntimeException | LinkageError e) {
            message="Local detector unavailable on this device. Use Talk or type.";
        } finally {
            Arrays.fill(frame,(short)0);
            if (recorder!=null) { try { recorder.stop(); } catch(RuntimeException ignored) {} finally { recorder.release(); } }
            final boolean activated=hit; final String result=message;
            main.post(() -> finish(id,result,activated));
        }
    }
    public IBinder onBind(Intent i) { return null; }
    public void onDestroy() { session.finish(ticket); worker.shutdown(); super.onDestroy(); }
}
