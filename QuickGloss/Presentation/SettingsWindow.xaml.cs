using System.ComponentModel;
using System.Windows;
using QuickGloss.Core;
using QuickGloss.Platform.Windows;

namespace QuickGloss.Presentation;

public partial class SettingsWindow : Window
{
    private readonly Func<UserSettings, bool, string?, string?> save;
    private Uri? keyEndpoint;

    internal SettingsWindow(UserSettings current, string? activeKey, Func<UserSettings, bool, string?, string?> save)
    {
        this.save = save;
        InitializeComponent();
        MaxHeight = SystemParameters.WorkArea.Height;

        EndpointText.Text = current.Endpoint;
        ModelText.Text = current.Model;
        PromptText.Text = current.SystemPrompt;
        Shortcut.ItemsSource = UserSettings.HotkeyOptions.Select(key => $"Ctrl+Alt+{key}");
        Shortcut.SelectedItem = $"Ctrl+Alt+{current.Key}";
        KeyText.MaxLength = CredentialStore.MaxKeyLength;
        if (activeKey is null)
            ErrorText.Text = $"Ctrl+Alt+{current.Key} 无法注册。请选择其他快捷键。";

        LoadCredentialStatus();
        EndpointText.TextChanged += (_, _) => OnEndpointChanged();
        EndpointText.LostKeyboardFocus += (_, _) => LoadCredentialStatus();
        RemoveKey.Checked += (_, _) =>
        {
            KeyText.Clear();
            KeyText.IsEnabled = false;
        };
        RemoveKey.Unchecked += (_, _) => KeyText.IsEnabled = true;
    }

    private void OnEndpointChanged()
    {
        if (UserSettings.TryEndpoint(EndpointText.Text.Trim(), out var endpoint) && SameEndpoint(endpoint))
            return;

        KeyText.Clear();
        RemoveKey.IsChecked = false;
        CredentialStatus.Text = "密钥按端点保存。";
    }

    private bool SameEndpoint(Uri endpoint) =>
        string.Equals(keyEndpoint?.AbsoluteUri, endpoint.AbsoluteUri, StringComparison.Ordinal);

    private void LoadCredentialStatus()
    {
        if (!UserSettings.TryEndpoint(EndpointText.Text.Trim(), out var endpoint))
            return;

        keyEndpoint = endpoint;
        try
        {
            CredentialStatus.Text = string.IsNullOrWhiteSpace(CredentialStore.Read(endpoint))
                ? "该端点尚未保存密钥。"
                : "该端点已保存密钥。留空可保留原密钥。";
        }
        catch (Win32Exception)
        {
            CredentialStatus.Text = "无法读取该端点的 Windows 凭据。";
        }
    }

    private void OnSave(object sender, RoutedEventArgs e)
    {
        if (!UserSettings.TryEndpoint(EndpointText.Text.Trim(), out var endpoint))
        {
            ErrorText.Text = "请输入完整的 HTTPS API 端点。仅本机测试可使用回环 HTTP。";
            EndpointText.Focus();
            return;
        }

        var model = ModelText.Text.Trim();
        if (model.Length == 0)
        {
            ErrorText.Text = "请输入模型名称。";
            ModelText.Focus();
            return;
        }

        var prompt = PromptText.Text.Trim();
        if (prompt.Length == 0)
        {
            ErrorText.Text = "请输入模型提示词，或恢复默认。";
            PromptText.Focus();
            return;
        }

        var key = KeyText.Password.Trim();
        if (key.Any(character => character is < '!' or > '~'))
        {
            ErrorText.Text = "API 密钥中不能包含空格或非 ASCII 字符。";
            KeyText.Focus();
            return;
        }

        var shortcut = ((string)Shortcut.SelectedItem)[^1..];
        var clearKey = RemoveKey.IsChecked == true;
        var failure = save(new UserSettings(endpoint.AbsoluteUri, model, shortcut, prompt),
            clearKey || key.Length > 0, clearKey ? null : key);
        if (failure is not null)
        {
            ErrorText.Text = failure;
            return;
        }

        KeyText.Clear();
        DialogResult = true;
    }

    private void OnResetPrompt(object sender, RoutedEventArgs e) => PromptText.Text = UserSettings.DefaultPrompt;
}
