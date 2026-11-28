using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Interop;

namespace QuickGloss.Platform.Windows;

internal static class DesktopPosition
{
    private const uint KeepZOrderAndFocus = 0x0004 | 0x0010;
    private const uint NoSize = 0x0001;
    private const uint NearestMonitor = 2;

    public static nint ExternalForeground()
    {
        var window = Native.GetForegroundWindow();
        Native.GetWindowThreadProcessId(window, out var process);
        return window != 0 && process != Environment.ProcessId ? window : 0;
    }

    public static Native.Point Cursor()
    {
        Native.GetCursorPos(out var point);
        return point;
    }

    public static void RestoreFocus(nint window)
    {
        if (window != 0 && Native.IsWindow(window))
            Native.SetForegroundWindow(window);
    }

    public static Placement? Prepare(Window window, Native.Point anchor, double preferredWidth)
    {
        var monitor = Native.MonitorFromPoint(anchor, NearestMonitor);
        var info = new Native.MonitorInfo { Size = Marshal.SizeOf<Native.MonitorInfo>() };
        if (!Native.GetMonitorInfo(monitor, ref info))
            return null;

        var work = info.Work;
        var handle = new WindowInteropHelper(window).EnsureHandle();
        if (Native.MonitorFromWindow(handle, NearestMonitor) != monitor)
        {
            // Put the HWND on the destination monitor before reading its DPI.
            Native.SetWindowPos(handle, 0, work.Left, work.Top, 1, 1, KeepZOrderAndFocus);
        }

        var scale = Math.Max(Native.GetDpiForWindow(handle), 96u) / 96d;
        window.MaxWidth = (work.Right - work.Left) / scale;
        window.MaxHeight = (work.Bottom - work.Top) / scale;
        window.Width = Math.Min(preferredWidth, window.MaxWidth);
        return new Placement(handle, work, anchor, (int)Math.Ceiling(10 * scale));
    }

    internal sealed class Placement(nint window, Native.Rect work, Native.Point anchor, int offset)
    {
        public void Position()
        {
            if (!Native.GetWindowRect(window, out var bounds))
                return;

            var left = Fit(anchor.X, offset, bounds.Right - bounds.Left, work.Left, work.Right);
            var top = Fit(anchor.Y, offset, bounds.Bottom - bounds.Top, work.Top, work.Bottom);
            Move(left, top, bounds);
        }

        public void KeepInWorkArea()
        {
            if (!Native.GetWindowRect(window, out var bounds))
                return;

            var left = Math.Clamp(bounds.Left, work.Left, Math.Max(work.Left, work.Right - (bounds.Right - bounds.Left)));
            var top = Math.Clamp(bounds.Top, work.Top, Math.Max(work.Top, work.Bottom - (bounds.Bottom - bounds.Top)));
            Move(left, top, bounds);
        }

        private void Move(int left, int top, Native.Rect bounds)
        {
            if (left != bounds.Left || top != bounds.Top)
                Native.SetWindowPos(window, 0, left, top, 0, 0, KeepZOrderAndFocus | NoSize);
        }

        private static int Fit(int anchor, int offset, int size, int start, int end)
        {
            var proposed = anchor + offset;
            if (proposed + size > end)
                proposed = anchor - offset - size;
            return Math.Clamp(proposed, start, Math.Max(start, end - size));
        }
    }
}
