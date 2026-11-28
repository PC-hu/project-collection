namespace QuickGloss.Core;

internal sealed record ChatMessage(string Role, string Content);

internal sealed record ChatConnection(Uri Endpoint, string Model, string ApiKey);

internal enum ChatProblem
{
    MissingKey, Timeout, Network, Authentication, Balance, Configuration,
    RateLimit, Service, InvalidResponse, Http, Credential
}

internal sealed record ChatReply(string? Text, bool Truncated = false, ChatProblem? Problem = null, int? Status = null)
{
    public static ChatReply Failed(ChatProblem problem, int? status = null) => new(null, Problem: problem, Status: status);
}

internal interface IChatBackend
{
    Task<ChatReply> CompleteAsync(ChatConnection connection, IReadOnlyList<ChatMessage> messages, CancellationToken token);
}
