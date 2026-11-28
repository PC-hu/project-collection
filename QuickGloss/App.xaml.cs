using System.ComponentModel;
using System.Net.Http;
using System.Windows;
using QuickGloss.Core;
using QuickGloss.Platform.Windows;
using QuickGloss.Presentation;
using QuickGloss.Providers.DeepSeek;

namespace QuickGloss;

public partial class App : Application
{
    private readonly SettingsStore store = new();
    private UserSettings settings = UserSettings.Default;
    private Mutex? instance;
    private HttpClient? client;
    private GlobalHotkey? hotkey;
    private TrayIcon? tray;
    private LookupWindow? lookup;
    private SettingsWindow? settingsWindow;
    internal bool Exiting { get; private set; }

    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        instance = new Mutex(false, @"Local\QuickGloss.Desktop", out var created);
        if (!created)
        {
            instance.Dispose();
            instance = null;
            Shutdown();
            return;
        }

        settings = store.Load();
        client = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false })
        {
            Timeout = Timeout.InfiniteTimeSpan
        };
        var conversation = new Conversation(new DeepSeekBackend(client), TimeSpan.FromSeconds(30));
        lookup = new LookupWindow(conversation, new SelectionReader(), () => settings, CredentialStore.Read, OpenSettings);
        hotkey = new GlobalHotkey();
        hotkey.Pressed += async () => await OpenAsync(capture: true);
        tray = new TrayIcon(async () => await OpenAsync(capture: false), OpenSettings, ExitApplication);

        if (hotkey.TryReserve(settings.Key) is { } registration)
            hotkey.Commit(registration);
        else
            tray.ReportHotkeyConflict(settings.Key);
    }

    private Task OpenAsync(bool capture)
    {
        if (settingsWindow is not null)
        {
            settingsWindow.Activate();
            return Task.CompletedTask;
        }

        var foreground = DesktopPosition.ExternalForeground();
        return lookup!.OpenAsync(capture, foreground, DesktopPosition.Cursor());
    }

    private void OpenSettings()
    {
        if (settingsWindow is not null)
        {
            settingsWindow.Activate();
            return;
        }

        lookup!.Stop();
        // Stop a capture that started while the lookup window was still hidden.
        if (!lookup.IsVisible)
            lookup.ClearForExit();

        var dialog = new SettingsWindow(settings, hotkey!.ActiveKey, SaveSettings);
        settingsWindow = dialog;
        if (lookup.IsVisible)
        {
            dialog.Owner = lookup;
            dialog.WindowStartupLocation = WindowStartupLocation.CenterOwner;
        }

        try
        {
            dialog.ShowDialog();
        }
        finally
        {
            settingsWindow = null;
        }
    }

    private string? SaveSettings(UserSettings updated, bool changeKey, string? key)
    {
        GlobalHotkey.Registration? pending = null;
        if (updated.Key != hotkey!.ActiveKey)
        {
            pending = hotkey.TryReserve(updated.Key);
            if (pending is null)
                return $"无法注册 Ctrl+Alt+{updated.Key}。请试试其他快捷键。";
        }

        try
        {
            var previousKey = changeKey ? CredentialStore.Read(updated.EndpointUri) : null;
            if (changeKey)
                CredentialStore.Write(updated.EndpointUri, key);

            try
            {
                if (updated != settings)
                    store.Save(updated);
            }
            catch (Exception error) when (error is IOException or UnauthorizedAccessException)
            {
                if (changeKey)
                    CredentialStore.Write(updated.EndpointUri, previousKey);
                return "无法写入设置。请检查当前用户的应用数据目录权限后重试。";
            }

            if (pending is not null)
            {
                hotkey.Commit(pending);
                pending = null;
            }

            settings = updated;
            return null;
        }
        catch (Win32Exception)
        {
            return "无法从 Windows 凭据管理器读取或保存密钥。请重试。";
        }
        finally
        {
            pending?.Dispose();
        }
    }

    private void ExitApplication()
    {
        Exiting = true;
        lookup?.ClearForExit();
        Shutdown();
    }

    protected override void OnExit(ExitEventArgs e)
    {
        tray?.Dispose();
        hotkey?.Dispose();
        client?.Dispose();
        instance?.Dispose();
        base.OnExit(e);
    }
}
