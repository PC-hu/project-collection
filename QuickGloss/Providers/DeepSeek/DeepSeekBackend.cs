using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using QuickGloss.Core;

namespace QuickGloss.Providers.DeepSeek;

internal sealed class DeepSeekBackend(HttpClient client) : IChatBackend
{
    public async Task<ChatReply> CompleteAsync(ChatConnection connection, IReadOnlyList<ChatMessage> messages, CancellationToken token)
    {
        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, connection.Endpoint);
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", connection.ApiKey);
            request.Content = JsonContent.Create(new
            {
                model = connection.Model,
                messages,
                stream = false,
                thinking = connection.Model == "deepseek-flash" ? new { type = "disabled" } : null
            }, options: new JsonSerializerOptions(JsonSerializerDefaults.Web)
            {
                DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull
            });

            using var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, token).ConfigureAwait(false);
            if (!response.IsSuccessStatusCode)
                return MapStatus((int)response.StatusCode);
            await using var body = await response.Content.ReadAsStreamAsync(token).ConfigureAwait(false);
            using var document = await JsonDocument.ParseAsync(body, cancellationToken: token).ConfigureAwait(false);
            return Parse(document.RootElement);
        }
        catch (Exception error) when (error is HttpRequestException or IOException)
        {
            return ChatReply.Failed(ChatProblem.Network);
        }
        catch (JsonException)
        {
            return ChatReply.Failed(ChatProblem.InvalidResponse);
        }
        catch (FormatException)
        {
            return ChatReply.Failed(ChatProblem.Credential);
        }
    }

    private static ChatReply Parse(JsonElement root)
    {
        if (!TryProperty(root, "choices", out var choices) ||
            choices.ValueKind != JsonValueKind.Array || choices.GetArrayLength() == 0)
            return ChatReply.Failed(ChatProblem.InvalidResponse);

        var first = choices[0];
        if (!TryProperty(first, "message", out var message) ||
            !TryProperty(message, "content", out var content) || content.ValueKind != JsonValueKind.String ||
            string.IsNullOrWhiteSpace(content.GetString()))
            return ChatReply.Failed(ChatProblem.InvalidResponse);

        var truncated = TryProperty(first, "finish_reason", out var reason) &&
            reason.ValueKind == JsonValueKind.String && reason.GetString() == "length";
        return new ChatReply(content.GetString(), truncated);
    }

    private static bool TryProperty(JsonElement element, string name, out JsonElement value)
    {
        value = default;
        return element.ValueKind == JsonValueKind.Object && element.TryGetProperty(name, out value);
    }

    private static ChatReply MapStatus(int status) => ChatReply.Failed(status switch
    {
        401 or 403 => ChatProblem.Authentication,
        402 => ChatProblem.Balance,
        400 or 404 or >= 300 and < 400 => ChatProblem.Configuration,
        429 => ChatProblem.RateLimit,
        >= 500 => ChatProblem.Service,
        _ => ChatProblem.Http
    }, status);
}
