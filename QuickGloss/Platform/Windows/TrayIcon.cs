using System.Drawing;
using System.Windows.Forms;

namespace QuickGloss.Platform.Windows;

internal sealed class TrayIcon : IDisposable
{
    private readonly ContextMenuStrip menu = new();
    private readonly NotifyIcon icon;

    public TrayIcon(Action open, Action settings, Action exit)
    {
        menu.Items.Add("打开浮窗", null, (_, _) => open());
        menu.Items.Add("设置", null, (_, _) => settings());
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("退出", null, (_, _) => exit());
        icon = new NotifyIcon { Icon = SystemIcons.Information, Text = "QuickGloss", ContextMenuStrip = menu, Visible = true };
        icon.DoubleClick += (_, _) => open();
    }

    public void ReportHotkeyConflict(string key) =>
        icon.ShowBalloonTip(5000, "QuickGloss", $"Ctrl+Alt+{key} 已被占用。请从托盘菜单打开设置并选择其他快捷键。", ToolTipIcon.Warning);

    public void Dispose()
    {
        icon.Visible = false;
        icon.Dispose();
        menu.Dispose();
    }
}
