package app.pocket;

public class LocalModelTest {
    public static void main(String[] args) {
        Model model = new LocalModel();
        check(model.answer("  TASK Buy oats  "), "task", "Buy oats");
        check(model.answer("note Museum opens at ten"), "note", "Museum opens at ten");
        check(model.answer("explain battery"), null, "microphone");
        check(model.answer("explain privacy"), null, "on-device");
        check(model.answer("explain memory"), null, "folder");
        check(model.answer("schedule a bank transfer"), null, "draft");
        System.out.println("PASS 6 local model cases");
    }
    static void check(Reply reply, String kind, String fragment) {
        if (!java.util.Objects.equals(reply.kind,kind) || !reply.text.contains(fragment))
            throw new AssertionError(fragment);
    }
}
