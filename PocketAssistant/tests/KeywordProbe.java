package app.pocket;
import java.io.*;
public class KeywordProbe {
    public static void main(String[] args) throws Exception {
        for (int i=1;i<args.length;i++) {
            boolean hit=false;
            try (Keyword keyword=new Keyword(new File(args[0])); DataInputStream in=new DataInputStream(new FileInputStream(args[i]))) {
                short[] frame=new short[Keyword.FRAME];
                try { keyword.accept(frame,frame.length+1); throw new AssertionError("accepted oversized input"); }
                catch (IllegalArgumentException expected) {}
                for (int j=0;j<Keyword.WINDOW/Keyword.FRAME+2;j++)
                    if(keyword.accept(frame,frame.length)) throw new AssertionError("silence triggered");
                while (in.available()>=2 && !hit) {
                    int n=Math.min(frame.length,in.available()/2);
                    for(int j=0;j<n;j++) frame[j]=Short.reverseBytes(in.readShort());
                    hit=keyword.accept(frame,n);
                }
            }
            System.out.println(new File(args[i]).getName()+" "+hit);
            if(hit!=new File(args[i]).getName().startsWith("positive")) throw new AssertionError(args[i]);
        }
    }
}
