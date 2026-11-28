using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;

namespace QuickGloss.Platform.Windows;

internal static class CredentialStore
{
    private const uint Generic = 1;
    private const uint LocalMachine = 2;
    private const int NotFound = 1168;
    public const int MaxKeyLength = 1280;

    public static string? Read(Uri endpoint)
    {
        if (!CredRead(Target(endpoint), Generic, 0, out var pointer))
        {
            var error = Marshal.GetLastWin32Error();
            if (error == NotFound)
                return null;
            throw new Win32Exception(error);
        }

        try
        {
            var entry = Marshal.PtrToStructure<Credential>(pointer);
            return Marshal.PtrToStringUni(entry.Blob, checked((int)entry.BlobSize / 2));
        }
        finally
        {
            CredFree(pointer);
        }
    }

    public static void Write(Uri endpoint, string? key)
    {
        var target = Target(endpoint);
        if (string.IsNullOrEmpty(key))
        {
            if (!CredDelete(target, Generic, 0))
            {
                var error = Marshal.GetLastWin32Error();
                if (error != NotFound)
                    throw new Win32Exception(error);
            }
            return;
        }

        var blob = Marshal.StringToCoTaskMemUni(key);
        try
        {
            var entry = new Credential
            {
                Type = Generic,
                Target = target,
                BlobSize = checked((uint)key.Length * 2),
                Blob = blob,
                Persist = LocalMachine,
                UserName = "QuickGloss"
            };
            if (!CredWrite(ref entry, 0))
                throw new Win32Exception(Marshal.GetLastWin32Error());
        }
        finally
        {
            Marshal.ZeroFreeCoTaskMemUnicode(blob);
        }
    }

    private static string Target(Uri endpoint) =>
        "QuickGloss/" + Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(endpoint.AbsoluteUri)));

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct Credential
    {
        public uint Flags;
        public uint Type;
        public string Target;
        public nint Comment;
        public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;
        public uint BlobSize;
        public nint Blob;
        public uint Persist;
        public uint AttributeCount;
        public nint Attributes;
        public nint TargetAlias;
        public string UserName;
    }

    [DllImport("advapi32.dll", EntryPoint = "CredReadW", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool CredRead(string target, uint type, uint flags, out nint credential);

    [DllImport("advapi32.dll", EntryPoint = "CredWriteW", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool CredWrite(ref Credential credential, uint flags);

    [DllImport("advapi32.dll", EntryPoint = "CredDeleteW", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool CredDelete(string target, uint type, uint flags);

    [DllImport("advapi32.dll")]
    private static extern void CredFree(nint credential);
}
