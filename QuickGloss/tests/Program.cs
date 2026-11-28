using System.Net;
using System.Net.Http;
using System.Text.Json;
using QuickGloss.Core;
using QuickGloss.Providers.DeepSeek;

var connection = new ChatConnection(new Uri(UserSettings.DefaultEndpoint), UserSettings.Default.Model, "test-key");

await CheckSupersededAsync(new ChatReply("旧回答"));
await CheckSupersededAsync(ChatReply.Failed(ChatProblem.Service, 503));
await CheckCancellationAsync();
await CheckHistoryAsync();
await CheckDeepSeekAsync();
Console.WriteLine("QuickGloss regression checks passed.");

async Task CheckSupersededAsync(ChatReply lateReply)
{
    var backend = new ControlledBackend();
    var session = new Conversation(backend, TimeSpan.FromSeconds(5));
    var first = session.SendAsync(session.Prepare("A"), connection);
    session.Reset();
    var second = session.SendAsync(session.Prepare("B"), connection);

    backend.Calls[1].Reply.SetResult(new ChatReply("新回答"));
    Check((await second)?.Text == "新回答", "The new request must complete.");
    backend.Calls[0].Reply.SetResult(lateReply);
    Check(await first is null && session.LatestAnswer == "新回答", "A late result must be discarded.");
    Check(backend.Calls[0].Token.IsCancellationRequested, "A superseded request must be cancelled.");
}

async Task CheckCancellationAsync()
{
    var backend = new ControlledBackend();
    var session = new Conversation(backend, TimeSpan.FromMilliseconds(100));
    var draft = session.Prepare("保持原文");
    var waiting = session.SendAsync(draft, connection);
    session.Stop();
    Check(await waiting is null && !session.HasTranslation, "Stopping must discard the request.");
    backend.Calls[0].Reply.SetResult(new ChatReply("取消后的结果"));

    var timedOut = await session.SendAsync(draft, connection);
    Check(timedOut?.Problem == ChatProblem.Timeout && backend.Calls[1].Token.IsCancellationRequested,
        "A backend that delays cancellation must still time out.");
    backend.Calls[1].Reply.SetResult(ChatReply.Failed(ChatProblem.Network));

    var retry = session.SendAsync(draft, connection);
    Check(ReferenceEquals(backend.Calls[2].Messages, backend.Calls[1].Messages), "Retry must use the same messages.");
    backend.Calls[2].Reply.SetResult(new ChatReply("重试结果"));
    Check((await retry)?.Text == "重试结果", "Retry must yield one response.");
    Check(session.Prepare("保持原文", "下一问").Messages.Count == 4, "Retry must commit one translation.");
}

async Task CheckHistoryAsync()
{
    var backend = new ControlledBackend();
    var session = new Conversation(backend, TimeSpan.FromSeconds(5));
    var request = session.SendAsync(session.Prepare("original"), connection);
    backend.Calls[^1].Reply.SetResult(new ChatReply("译文"));
    await request;
    for (var index = 0; index < 6; index++)
    {
        request = session.SendAsync(session.Prepare("original", $"问题 {index}"), connection);
        backend.Calls[^1].Reply.SetResult(new ChatReply($"回答 {index}"));
        await request;
    }

    var snapshot = session.Prepare("original", "本次问题").Messages;
    Check(snapshot.Select(message => message.Role).SequenceEqual(
        new[] { "system", "user", "assistant", "user", "assistant", "user", "assistant", "user", "assistant", "user", "assistant", "user" }),
        "History must preserve whole turns and stay within the limit.");
    Check(snapshot.Skip(1).Select(message => message.Content).SequenceEqual(
        new[] { "original", "译文", "问题 2", "回答 2", "问题 3", "回答 3", "问题 4", "回答 4", "问题 5", "回答 5", "本次问题" }),
        "History must preserve the original and the newest completed turns.");
    session.Reset();
    Check(session.LatestAnswer is null, "A new session must clear the previous answers.");
}

async Task CheckDeepSeekAsync()
{
    var replies = new (HttpStatusCode Status, string Body, ChatProblem? Problem)[]
    {
        (HttpStatusCode.OK, """{"choices":[{"message":{"content":"已过期。"},"finish_reason":"length"}]}""", null),
        (HttpStatusCode.OK, """{"choices":[{"message":{"content":" "}}]}""", ChatProblem.InvalidResponse),
        (HttpStatusCode.OK, """{"choices":[null]}""", ChatProblem.InvalidResponse),
        (HttpStatusCode.OK, "invalid-json", ChatProblem.InvalidResponse),
        (HttpStatusCode.Unauthorized, "", ChatProblem.Authentication),
        (HttpStatusCode.Forbidden, "", ChatProblem.Authentication),
        (HttpStatusCode.PaymentRequired, "", ChatProblem.Balance),
        (HttpStatusCode.NotFound, "", ChatProblem.Configuration),
        (HttpStatusCode.Found, "", ChatProblem.Configuration),
        (HttpStatusCode.TooManyRequests, "", ChatProblem.RateLimit),
        (HttpStatusCode.BadGateway, "", ChatProblem.Service)
    };

    foreach (var (status, body, expected) in replies)
    {
        using var client = new HttpClient(new StubHttpHandler(async request =>
        {
            Check(request.RequestUri == connection.Endpoint && request.Method == HttpMethod.Post, "Send to the configured endpoint.");
            Check(request.Headers.Authorization?.ToString() == "Bearer test-key", "Send bearer authentication.");
            using var document = JsonDocument.Parse(await request.Content!.ReadAsStringAsync());
            var json = document.RootElement;
            Check(json.GetProperty("model").GetString() == "deepseek-flash" &&
                  json.GetProperty("thinking").GetProperty("type").GetString() == "disabled" &&
                  !json.GetProperty("stream").GetBoolean(), "Use Flash without thinking or streaming.");
            Check(json.GetProperty("messages")[0].GetProperty("content").GetString() == "测试", "Send UTF-8 message content.");
            return new HttpResponseMessage(status) { Content = new StringContent(body) };
        }));
        var backend = new DeepSeekBackend(client);
        var result = await backend.CompleteAsync(connection, [new ChatMessage("user", "测试")], CancellationToken.None);
        Check(result.Problem == expected, $"Unexpected result for HTTP {(int)status}.");
        if (expected is null)
            Check(result.Text == "已过期。" && result.Truncated, "Parse answer and length limit.");
    }

    using var offline = new HttpClient(new StubHttpHandler(_ => throw new HttpRequestException("unavailable")));
    var failed = await new DeepSeekBackend(offline).CompleteAsync(connection, [], CancellationToken.None);
    Check(failed.Problem == ChatProblem.Network, "Map connection failures.");
}

static void Check(bool passed, string message)
{
    if (!passed)
        throw new InvalidOperationException(message);
}

internal sealed class ControlledBackend : IChatBackend
{
    public sealed record Call(
        IReadOnlyList<ChatMessage> Messages,
        CancellationToken Token,
        TaskCompletionSource<ChatReply> Reply);

    public List<Call> Calls { get; } = [];

    public Task<ChatReply> CompleteAsync(ChatConnection connection, IReadOnlyList<ChatMessage> messages, CancellationToken token)
    {
        var call = new Call(messages, token, new TaskCompletionSource<ChatReply>(TaskCreationOptions.RunContinuationsAsynchronously));
        Calls.Add(call);
        return call.Reply.Task;
    }
}

internal sealed class StubHttpHandler(Func<HttpRequestMessage, Task<HttpResponseMessage>> send) : HttpMessageHandler
{
    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token) => send(request);
}
