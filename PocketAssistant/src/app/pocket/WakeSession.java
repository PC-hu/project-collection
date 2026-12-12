package app.pocket;

/** One active ticket. Cancellation invalidates queued starts and worker callbacks. */
final class WakeSession {
    private long generation;
    private boolean active;
    synchronized long begin() { active = true; return ++generation; }
    synchronized boolean current(long id) { return active && generation == id; }
    synchronized boolean finish(long id) {
        if (!current(id)) return false;
        active = false;
        return true;
    }
    synchronized void cancel() { active = false; }
}
