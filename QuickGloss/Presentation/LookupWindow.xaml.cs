using System.Collections.ObjectModel;
using System.ComponentModel;
using System.Text;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Interop;
using System.Windows.Threading;
using QuickGloss.Core;
using QuickGloss.Platform.Windows;

namespace QuickGloss.Presentation;

public partial class LookupWindow : Window
{
    private const double DefaultWidth = 320;
    private readonly Conversation conversation;
    private readonly SelectionReader selection;
    private readonly Func<UserSettings> settings;
    private readonly Func<Uri, string?> readCredential;
    private readonly Action openSettings;
    private readonly ObservableCollection<Answer> answers = [];
    private Conversation.Draft? retry;
    private DesktopPosition.Placement? placement;
    private OutsideClick? outsideClick;
    private bool dismissOnDeactivation;
    private nint previousWindow;
    private bool busy;

    internal LookupWindow(Conversation conversation, SelectionReader selection, Func<UserSettings> settings,
        Func<Uri, string?> readCredential, Action openSettings)
    {
        this.conversation = conversation;
        this.selection = selection;
        this.settings = settings;
        this.readCredential = readCredential;
        this.openSettings = openSettings;
        InitializeComponent();
        Answers.ItemsSource = answers;
    }

    internal async Task OpenAsync(bool capture, nint foreground, Native.Point anchor)
    {
        Clear();
        if (foreground != 0 || !IsActive)
            previousWindow = foreground;

        if (!capture)
        {
            ShowAt(anchor);
            StatusText.Text = "输入或粘贴原文，按 Ctrl+Enter 翻译。";
            SourceText.Focus();
            return;
        }

        var operation = conversation.Begin();
        if (IsVisible)
        {
            StatusText.Text = "正在读取选区…";
            SetBusy(true);
        }

        SelectionResult result;
        try
        {
            result = await selection.ReadAsync(foreground, operation.Token);
        }
        catch (OperationCanceledException) when (operation.Token.IsCancellationRequested)
        {
            return;
        }

        if (!conversation.IsCurrent(operation))
            return;

        SourceText.Text = result.Text ?? "";
        ShowAt(anchor);
        SetBusy(false);
        if (result.State == SelectionState.Found)
        {
            await SubmitAsync();
            return;
        }

        StatusText.Text = SelectionReader.IsVisualStudioCode(foreground)
            ? "VS Code 未读到选区。可开启 Accessibility Support，或粘贴原文。"
            : result.State switch
        {
            SelectionState.Empty => "未选中文字。可输入或粘贴原文。",
            SelectionState.Unsupported => "当前控件未提供文本选区。可输入或粘贴原文。",
            SelectionState.TimedOut => "读取选区超时。可粘贴原文。",
            _ => "无法访问当前选区。可输入或粘贴原文。"
        };
        SourceText.Focus();
    }

    private void ShowAt(Native.Point anchor)
    {
        StopWatchingOutsideClicks();
        placement = null;
        SizeToContent = SizeToContent.Height;
        placement = DesktopPosition.Prepare(this, anchor, DefaultWidth);
        Show();
        UpdateLayout();
        placement?.Position();
        WatchOutsideClicks();
        Activate();
        SourceText.Focus();
    }

    private void OnPopupSizeChanged(object sender, SizeChangedEventArgs e)
    {
        if (!IsVisible || SizeToContent != SizeToContent.Height || placement is not { } current)
            return;

        _ = Dispatcher.InvokeAsync(() =>
        {
            if (placement == current && IsVisible && SizeToContent == SizeToContent.Height)
                current.KeepInWorkArea();
        }, DispatcherPriority.Loaded);
    }

    private void WatchOutsideClicks()
    {
        var handle = new WindowInteropHelper(this).Handle;
        OutsideClick? watching = null;
        try
        {
            watching = new OutsideClick(handle, () =>
            {
                _ = Dispatcher.InvokeAsync(() =>
                {
                    if (outsideClick == watching && IsVisible && Native.IsWindowEnabled(handle))
                        Dismiss(restoreFocus: false);
                }, DispatcherPriority.Input);
            });
            outsideClick = watching;
            dismissOnDeactivation = false;
        }
        catch (Win32Exception)
        {
            dismissOnDeactivation = true;
        }
    }

    protected override void OnDeactivated(EventArgs e)
    {
        base.OnDeactivated(e);
        if (dismissOnDeactivation && IsVisible && Native.IsWindowEnabled(new WindowInteropHelper(this).Handle))
            Dismiss(restoreFocus: false);
    }

    private Task SubmitAsync()
    {
        if (busy)
            return Task.CompletedTask;

        var isQuestion = conversation.HasTranslation;
        var input = isQuestion ? QuestionText : SourceText;
        if (string.IsNullOrWhiteSpace(input.Text))
        {
            input.Focus();
            return Task.CompletedTask;
        }

        var limit = isQuestion ? Conversation.QuestionLimit : Conversation.SourceLimit;
        if (input.Text.EnumerateRunes().Count() > limit)
        {
            StatusText.Text = $"请将{(isQuestion ? "追问" : "原文")}缩短到 {limit} 个字符以内。";
            input.Focus();
            return Task.CompletedTask;
        }

        var draft = MatchingRetry() ?? conversation.Prepare(SourceText.Text, isQuestion ? input.Text : null, settings().SystemPrompt);
        return SendAsync(draft);
    }

    private async Task SendAsync(Conversation.Draft draft)
    {
        var current = settings();
        draft = draft.WithPrompt(current.SystemPrompt);
        retry = draft;
        string? key;
        try
        {
            key = readCredential(current.EndpointUri);
        }
        catch (Win32Exception)
        {
            ShowProblem(ChatReply.Failed(ChatProblem.Credential));
            return;
        }

        if (string.IsNullOrWhiteSpace(key))
        {
            ShowProblem(ChatReply.Failed(ChatProblem.MissingKey));
            return;
        }

        StatusText.Text = draft.IsQuestion ? "正在回答…" : "正在翻译…";
        SetBusy(true);
        var reply = await conversation.SendAsync(draft, new ChatConnection(current.EndpointUri, current.Model, key));
        if (reply is null)
            return;

        if (reply.Text is { } answer)
        {
            retry = null;
            answers.Add(new Answer(draft.IsQuestion ? draft.Input : null, answer, reply.Truncated));
            if (answers.Count > 5)
                answers.RemoveAt(1);

            ClearDraft(QuestionText);
            StatusText.Text = "";
            SetBusy(false);
            AnswerScroll.UpdateLayout();
            AnswerScroll.ScrollToEnd();
            if (IsActive)
                QuestionText.Focus();
        }
        else
        {
            ShowProblem(reply);
        }
    }

    private void ShowProblem(ChatReply reply)
    {
        var message = reply.Problem switch
        {
            ChatProblem.MissingKey => "请在设置中保存 API 密钥，然后重试。",
            ChatProblem.Credential => "无法使用 Windows 保存的密钥。请在设置中检查并重新保存。",
            ChatProblem.Timeout => "请求超时，可以重试。",
            ChatProblem.Network => "无法连接服务。请检查网络连接后重试。",
            ChatProblem.Authentication => "认证失败。请检查 API 密钥及其权限后重试。",
            ChatProblem.Balance => "请检查服务账户余额，充值后重试。",
            ChatProblem.Configuration => "请检查设置中的 API 端点和模型后重试。",
            ChatProblem.RateLimit => "请求受到限流，请稍后重试。",
            ChatProblem.Service => "服务暂不可用，请稍后重试。",
            ChatProblem.InvalidResponse => "服务返回了空回答或无效响应，可以重试。",
            _ => "请求失败，可以重试。"
        };

        StatusText.Text = reply.Status is { } status ? $"HTTP {status} · {message}" : message;
        SetBusy(false);
    }

    private void SetBusy(bool isBusy)
    {
        busy = isBusy;
        SourceText.IsReadOnly = busy || conversation.HasTranslation;
        QuestionText.IsReadOnly = busy;
        var answerVisibility = conversation.HasTranslation ? Visibility.Visible : Visibility.Collapsed;
        AnswerHeader.Visibility = AnswerPanel.Visibility = QuestionText.Visibility = answerVisibility;
        SendButton.Content = conversation.HasTranslation ? "追问" : "翻译";
        AnswerHeading.Text = answers.Count > 1 ? "译文与追问" : "译文";
        StopButton.Visibility = busy ? Visibility.Visible : Visibility.Collapsed;
        CopyButton.IsEnabled = conversation.HasTranslation;
        RefreshActions();
    }

    private void RefreshActions()
    {
        var input = conversation.HasTranslation ? QuestionText : SourceText;
        var canRetry = !busy && MatchingRetry() is not null;
        SendButton.IsEnabled = !string.IsNullOrWhiteSpace(input.Text);
        SendButton.Visibility = busy || canRetry ? Visibility.Collapsed : Visibility.Visible;
        RetryButton.Visibility = canRetry ? Visibility.Visible : Visibility.Collapsed;
    }

    private Conversation.Draft? MatchingRetry()
    {
        var isQuestion = conversation.HasTranslation;
        var input = isQuestion ? QuestionText : SourceText;
        return retry is { } draft && draft.IsQuestion == isQuestion && draft.Input == input.Text ? draft : null;
    }

    private void Clear()
    {
        conversation.Reset();
        retry = null;
        ClearDraft(SourceText);
        ClearDraft(QuestionText);
        answers.Clear();
        StatusText.Text = "";
        SetBusy(false);
    }

    private static void ClearDraft(TextBox input)
    {
        input.IsUndoEnabled = false;
        input.Clear();
        input.IsUndoEnabled = true;
    }

    internal void Stop()
    {
        if (!busy)
            return;

        conversation.Stop();
        StatusText.Text = retry is null ? "已停止取词。可输入或粘贴原文。" : "已停止请求，可重试。";
        SetBusy(false);
    }

    internal void ClearForExit()
    {
        StopWatchingOutsideClicks();
        Clear();
    }

    private void StopWatchingOutsideClicks()
    {
        outsideClick?.Dispose();
        outsideClick = null;
        dismissOnDeactivation = false;
    }

    private async void OnSend(object sender, RoutedEventArgs e) => await SubmitAsync();

    private async void OnRetry(object sender, RoutedEventArgs e)
    {
        if (!busy && retry is not null && RetryButton.Visibility == Visibility.Visible)
            await SendAsync(retry);
    }

    private void OnDraftChanged(object sender, TextChangedEventArgs e)
    {
        if (SendButton is not null)
            RefreshActions();
    }

    private void OnCopy(object sender, RoutedEventArgs e)
    {
        if (conversation.LatestAnswer is not { } answer)
            return;

        try
        {
            Clipboard.SetText(answer);
            StatusText.Text = "已复制回答。";
        }
        catch (System.Runtime.InteropServices.ExternalException)
        {
            StatusText.Text = "剪贴板正被占用，请重试复制。";
        }
    }

    private void OnStop(object sender, RoutedEventArgs e) => Stop();

    private void OnSettings(object sender, RoutedEventArgs e) => openSettings();

    private async void OnPreviewKeyDown(object sender, KeyEventArgs e)
    {
        if (e.Key == Key.Escape)
        {
            e.Handled = true;
            Dismiss();
        }
        else if (e.Key == Key.Enter && Keyboard.Modifiers == ModifierKeys.Control)
        {
            e.Handled = true;
            await SubmitAsync();
        }
    }

    private void OnClosing(object? sender, CancelEventArgs e)
    {
        if (Application.Current is App { Exiting: true })
            return;
        e.Cancel = true;
        Dismiss();
    }

    private void Dismiss(bool restoreFocus = true)
    {
        var restore = restoreFocus && IsActive;
        StopWatchingOutsideClicks();
        Hide();
        placement = null;
        Clear();
        if (restore)
            DesktopPosition.RestoreFocus(previousWindow);
        previousWindow = 0;
    }

    public sealed record Answer(string? Question, string Text, bool Truncated);
}
