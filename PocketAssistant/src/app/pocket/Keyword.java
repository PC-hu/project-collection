package app.pocket;

import edu.cmu.pocketsphinx.*;
import java.io.File;

/** Single-worker decoder. No language model, dictation search or raw-data cache. */
final class Keyword implements AutoCloseable {
    static final String PHRASE = "oh mighty computer";
    static final int FRAME = 1600, WINDOW = 16000 * 8;
    private final Decoder decoder;
    private int samples;

    Keyword(File directory) {
        System.loadLibrary("pocketsphinx_jni");
        Config config = Decoder.defaultConfig();
        try {
            config.setString("-hmm",new File(directory,"en-us-ptm").getPath());
            config.setString("-dict",new File(directory,"phrase.dict").getPath());
            config.setString("-logfn","/dev/null");
            config.setFloat("-samprate",16000);
            config.setFloat("-kws_threshold",1e-20);
            decoder = new Decoder(config);
        } finally { config.delete(); }
        decoder.setKeyphrase("activation",PHRASE);
        decoder.setSearch("activation");
        decoder.startUtt();
    }
    boolean accept(short[] frame,int count) {
        if (count < 1 || count > FRAME || count > frame.length) throw new IllegalArgumentException();
        if (samples + count > WINDOW) {
            decoder.endUtt(); decoder.startUtt(); samples = 0;
        }
        samples += count;
        if (decoder.processRaw(frame,count,false,false) < 0) throw new IllegalStateException("decoder");
        Hypothesis result = decoder.hyp();
        return result != null && PHRASE.equals(result.getHypstr().trim());
    }
    public void close() { decoder.endUtt(); decoder.delete(); }
}
