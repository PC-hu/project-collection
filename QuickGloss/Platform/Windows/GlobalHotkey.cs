using System.Windows.Interop;

namespace QuickGloss.Platform.Windows;

internal sealed class GlobalHotkey : IDisposable
{
    private const int HotkeyMessage = 0x0312;
    private const uint ControlAltNoRepeat = 0x0002 | 0x0001 | 0x4000;
    private readonly HwndSource source = new(new HwndSourceParameters("QuickGloss Hotkey")
    {
        ParentWindow = new nint(-3), // HWND_MESSAGE
        WindowStyle = 0
    });
    private int nextId;
    private Registration? active;

    public GlobalHotkey() => source.AddHook(HandleMessage);

    public event Action? Pressed;
    public string? ActiveKey => active?.Key;

    public Registration? TryReserve(string key)
    {
        // Keep the current registration until the new settings have been saved.
        var id = nextId = nextId % 0xBFFF + 1;
        return Native.RegisterHotKey(source.Handle, id, ControlAltNoRepeat, key[0])
            ? new Registration(source.Handle, id, key)
            : null;
    }

    public void Commit(Registration registration)
    {
        active?.Dispose();
        active = registration;
    }

    private nint HandleMessage(nint handle, int message, nint wParam, nint lParam, ref bool handled)
    {
        if (message == HotkeyMessage && active is not null && wParam == active.Id)
        {
            handled = true;
            Pressed?.Invoke();
        }
        return 0;
    }

    public void Dispose()
    {
        active?.Dispose();
        source.RemoveHook(HandleMessage);
        source.Dispose();
    }

    internal sealed class Registration(nint window, int id, string key) : IDisposable
    {
        public int Id { get; } = id;
        public string Key { get; } = key;
        public void Dispose() => Native.UnregisterHotKey(window, Id);
    }
}
