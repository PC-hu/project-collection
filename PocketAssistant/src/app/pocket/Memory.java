package app.pocket;

import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

interface Memory {
    List<Item> list() throws IOException;
    String read(Item item) throws IOException;
    void save(String kind, String text) throws IOException;
    void delete(Item item) throws IOException;
}
final class Item {
    final Uri uri;
    final String name;
    Item(Uri uri, String name) { this.uri = uri; this.name = name; }
}
final class Folder implements Memory {
    final ContentResolver resolver;
    final Uri tree, root;
    Folder(ContentResolver resolver, Uri tree) {
        this.resolver = resolver;
        this.tree = tree;
        root = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
    }
    public List<Item> list() throws IOException {
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
        List<Item> items = new ArrayList<>();
        try (Cursor c = resolver.query(children, new String[]{Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
            if (c == null) throw new IOException("Folder unavailable");
            while (c.moveToNext()) {
                String name = c.getString(1);
                if (name != null && name.matches("pocket-(task|note)-[a-f0-9-]{36}\\.txt"))
                    items.add(new Item(DocumentsContract.buildDocumentUriUsingTree(tree,c.getString(0)), name));
            }
        }
        items.sort(Comparator.comparing(i -> i.name));
        return items;
    }
    public String read(Item item) throws IOException {
        try (InputStream in = resolver.openInputStream(item.uri)) {
            if (in == null) throw new IOException("Item unavailable");
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] bytes = new byte[2048];
            int count;
            while ((count = in.read(bytes)) != -1) {
                if (buffer.size() + count > 32768) throw new IOException("Item exceeds 32 KiB");
                buffer.write(bytes, 0, count);
            }
            return buffer.toString("UTF-8");
        }
    }
    public void save(String kind, String text) throws IOException {
        Uri item = DocumentsContract.createDocument(resolver, root, "text/plain", "pocket-" + kind + "-" + UUID.randomUUID() + ".txt");
        if (item == null) throw new IOException("Cannot create item");
        try { write(resolver, item, text); }
        catch (IOException | RuntimeException failure) {
            DocumentsContract.deleteDocument(resolver, item);
            throw failure;
        }
    }
    static void write(ContentResolver resolver, Uri item, String text) throws IOException {
        try (OutputStream out = resolver.openOutputStream(item, "wt")) {
            if (out == null) throw new IOException("Cannot open destination");
            out.write(text.getBytes(StandardCharsets.UTF_8));
        }
    }
    public void delete(Item item) throws IOException {
        if (!DocumentsContract.deleteDocument(resolver, item.uri)) throw new IOException("Delete failed");
    }
}
