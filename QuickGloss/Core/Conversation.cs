namespace QuickGloss.Core;

internal sealed class Conversation(IChatBackend backend, TimeSpan timeout)
{
    public const int SourceLimit = 8000;
    public const int QuestionLimit = 2000;
    private const int RecentPairLimit = 4;

    private CancellationTokenSource? cancellation;
    private long version;
    private readonly List<(string Question, string Answer)> followUps = [];
    private string? translation;

    public bool HasTranslation => translation is not null;
    public string? LatestAnswer => followUps.Count == 0 ? translation : followUps[^1].Answer;

    public readonly record struct Operation(long Version, CancellationToken Token);
    public sealed record Draft(string Input, bool IsQuestion, IReadOnlyList<ChatMessage> Messages)
    {
        public Draft WithPrompt(string prompt)
        {
            if (Messages[0].Content == prompt)
                return this;

            var updated = Messages.ToArray();
            updated[0] = new ChatMessage("system", prompt);
            return this with { Messages = Array.AsReadOnly(updated) };
        }
    }

    public Operation Begin()
    {
        Stop();
        cancellation = new CancellationTokenSource();
        return new Operation(version, cancellation.Token);
    }

    public bool IsCurrent(Operation operation) => version == operation.Version;

    public void Stop()
    {
        version++;
        cancellation?.Cancel();
        cancellation?.Dispose();
        cancellation = null;
    }

    public void Reset()
    {
        Stop();
        translation = null;
        followUps.Clear();
    }

    public Draft Prepare(string source, string? question = null, string prompt = UserSettings.DefaultPrompt)
    {
        var messages = new List<ChatMessage> { new("system", prompt), new("user", source) };
        if (question is null)
            return new Draft(source, false, messages.AsReadOnly());

        messages.Add(new ChatMessage("assistant", translation
            ?? throw new InvalidOperationException("A translation is required before a follow-up.")));
        foreach (var pair in followUps)
        {
            messages.Add(new ChatMessage("user", pair.Question));
            messages.Add(new ChatMessage("assistant", pair.Answer));
        }

        messages.Add(new ChatMessage("user", question));
        return new Draft(question, true, messages.AsReadOnly());
    }

    // Calls and continuations run on the owner thread. The backend may work on any thread.
    public async Task<ChatReply?> SendAsync(Draft draft, ChatConnection connection)
    {
        var operation = Begin();
        using var deadline = CancellationTokenSource.CreateLinkedTokenSource(operation.Token);
        deadline.CancelAfter(timeout);

        ChatReply reply;
        try
        {
            reply = await backend.CompleteAsync(connection, draft.Messages, deadline.Token).WaitAsync(deadline.Token);
        }
        catch (OperationCanceledException) when (deadline.IsCancellationRequested)
        {
            reply = ChatReply.Failed(ChatProblem.Timeout);
        }

        if (!IsCurrent(operation))
            return null;
        if (reply.Text is not { } answer)
            return reply;

        if (draft.IsQuestion)
        {
            followUps.Add((draft.Input, answer));
            if (followUps.Count > RecentPairLimit)
                followUps.RemoveAt(0);
        }
        else
        {
            translation = answer;
        }

        return reply;
    }
}
