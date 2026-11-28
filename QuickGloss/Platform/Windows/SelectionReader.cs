using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Windows.Automation;

namespace QuickGloss.Platform.Windows;

internal enum SelectionState { Found, Empty, Unsupported, Unavailable, TimedOut }

internal sealed record SelectionResult(SelectionState State, string? Text = null);

internal sealed class SelectionReader
{
    private static readonly TimeSpan ReadTimeout = TimeSpan.FromMilliseconds(900);
    // A provider can block inside a native UIA call. Allow only one worker at a time,
    // and use the same deadline for both waiting for the worker and reading the selection.
    private readonly SemaphoreSlim worker = new(1);

    public static bool IsVisualStudioCode(nint window)
    {
        if (Native.GetWindowThreadProcessId(window, out var id) == 0)
            return false;
        try
        {
            using var process = Process.GetProcessById((int)id);
            return process.ProcessName is "Code" or "Code - Insiders" or "VSCodium";
        }
        catch (Exception error) when (error is ArgumentException or InvalidOperationException or System.ComponentModel.Win32Exception)
        {
            return false;
        }
    }

    public async Task<SelectionResult> ReadAsync(nint foreground, CancellationToken token)
    {
        if (foreground == 0)
            return new(SelectionState.Unsupported);

        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(token);
        deadline.CancelAfter(ReadTimeout);
        var readToken = deadline.Token;
        try
        {
            await worker.WaitAsync(readToken).ConfigureAwait(false);
            var result = new TaskCompletionSource<SelectionResult>(TaskCreationOptions.RunContinuationsAsynchronously);
            try
            {
                var thread = new Thread(() =>
                {
                    try
                    {
                        result.TrySetResult(ReadSelection(foreground, readToken));
                    }
                    finally
                    {
                        worker.Release();
                    }
                }) { IsBackground = true, Name = "QuickGloss UI Automation" };
                thread.SetApartmentState(ApartmentState.MTA);
                thread.Start();
            }
            catch
            {
                worker.Release();
                throw;
            }

            return await result.Task.WaitAsync(readToken).ConfigureAwait(false);
        }
        catch (OperationCanceledException) when (!token.IsCancellationRequested)
        {
            return new(SelectionState.TimedOut);
        }
    }

    private static SelectionResult ReadSelection(nint foreground, CancellationToken token)
    {
        try
        {
            if (token.IsCancellationRequested || Native.GetForegroundWindow() != foreground)
                return new(SelectionState.Unavailable);

            var element = AutomationElement.FocusedElement;
            if (element is null)
                return new(SelectionState.Unavailable);

            // Some Chromium accessibility providers expose the editor between control-view nodes.
            var walker = TreeWalker.RawViewWalker;
            for (var level = 0; element is not null && level < 24 && !token.IsCancellationRequested; level++)
            {
                if (element.Current.IsPassword || Native.GetForegroundWindow() != foreground)
                    return new(SelectionState.Unavailable);

                if (element.TryGetCurrentPattern(TextPattern.Pattern, out var pattern) &&
                    pattern is TextPattern text && text.SupportedTextSelection != SupportedTextSelection.None)
                {
                    var selection = text.GetSelection()
                        .Select(range => range.GetText(-1))
                        .Where(value => !string.IsNullOrWhiteSpace(value));
                    var source = string.Join(Environment.NewLine, selection);
                    if (Native.GetForegroundWindow() != foreground)
                        return new(SelectionState.Unavailable);
                    return source.Length == 0 ? new(SelectionState.Empty) : new(SelectionState.Found, source);
                }

                element = walker.GetParent(element);
            }

            return new(SelectionState.Unsupported);
        }
        catch (Exception error) when (error is ElementNotAvailableException or UnauthorizedAccessException
                                      or COMException or InvalidOperationException or ArgumentException)
        {
            return new(SelectionState.Unavailable);
        }
    }
}
