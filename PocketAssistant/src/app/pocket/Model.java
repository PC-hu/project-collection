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
        if (lower.contains("privacy")) return new Reply("Talk uses Android’s on-device recognizer. Only items you approve are saved in your chosen folder.", null);
        if (lower.contains("battery")) return new Reply("The microphone starts only when you tap Talk. Returning to another app cancels listening.", null);
        if (lower.contains("memory")) return new Reply("Choose a local folder for memory. Each approved task or note becomes a text file you can open outside the app.", null);
        return new Reply("I can explain privacy, battery or memory. Start a request with “task ” or “note ” to draft an item.", null);
    }
}
