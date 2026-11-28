using System.ComponentModel;
using System.Runtime.InteropServices;

namespace QuickGloss.Platform.Windows;

internal sealed class OutsideClick : IDisposable
{
    private const int LowLevelMouse = 14;
    private readonly Native.MouseHook callback;
    private nint hook;

    public OutsideClick(nint window, Action dismiss)
    {
        callback = (code, message, data) =>
        {
            if (code >= 0 && IsButtonDown(message) && Native.IsWindowEnabled(window)
                && Native.GetWindowRect(window, out var bounds))
            {
                // MSLLHOOKSTRUCT starts with the click position in screen pixels.
                var point = Marshal.PtrToStructure<Native.Point>(data);
                if (point.X < bounds.Left || point.X >= bounds.Right ||
                    point.Y < bounds.Top || point.Y >= bounds.Bottom)
                    dismiss();
            }

            return Native.CallNextHookEx(0, code, message, data);
        };
        hook = Native.SetWindowsHookEx(LowLevelMouse, callback, Native.GetModuleHandle(null), 0);
        if (hook == 0)
            throw new Win32Exception(Marshal.GetLastWin32Error());
    }

    private static bool IsButtonDown(nint message) =>
        (int)message is 0x0201 or 0x0204 or 0x0207 or 0x020B; // Left, right, middle, X button

    public void Dispose()
    {
        if (hook != 0)
        {
            Native.UnhookWindowsHookEx(hook);
            hook = 0;
        }
    }
}
