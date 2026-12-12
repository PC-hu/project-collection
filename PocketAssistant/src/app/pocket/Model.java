package app.pocket;

import java.util.Locale;

interface Model { Reply answer(String text); }

final class Reply {
    final String text, kind;
    Reply(String text, String kind) { this.text = text; this.kind = kind; }
}

final class LocalModel implements Model {
    public Reply answer(String input) {
        String text = input.trim();
        String lower = text.toLowerCase(Locale.ROOT);
        for (String kind : new String[]{"task", "note"}) {
            if (lower.startsWith(kind + " ")) {
                return new Reply(text.substring(kind.length()).trim(), kind);
            }
        }
        if (lower.contains("privacy")) return new Reply("Talk uses on-device speech. Wake detection stays local. A speech gateway receives a request only after you confirm sending it.", null);
        if (lower.contains("battery")) return new Reply("A local wake session keeps the microphone and CPU active for up to five minutes. Stop it or leave the app to conserve power.", null);
        if (lower.contains("memory")) return new Reply("Choose a local folder for memory. Each approved task or note becomes a text file you can open outside the app.", null);
        return new Reply("I can explain privacy, battery or memory. Start a request with “task ” or “note ” to draft an item.", null);
    }
}
