package app.pocket;
public class WakeSessionTest {
    public static void main(String[] ignored) {
        WakeSession s = new WakeSession();
        long first=s.begin();
        if (!s.current(first)) throw new AssertionError();
        s.cancel();
        if (s.finish(first)) throw new AssertionError("late wake after stop");
        long next=s.begin();
        if (s.finish(first) || !s.current(next)) throw new AssertionError("stale callback");
        if (!s.finish(next) || s.finish(next)) throw new AssertionError("duplicate completion");
        long failure=s.begin();
        if (!s.finish(failure) || s.current(failure)) throw new AssertionError("failed session stayed active");
        System.out.println("PASS stop, stale completion, one shot and failure");
    }
}
