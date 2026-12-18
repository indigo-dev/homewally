using System.Net.Http;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using System.Windows.Forms;

namespace HomeWally.Windows;

/// <summary>
/// Native WebView2 bridge exposed to https://homewally.local/ as window.HomeWallyWindows.
/// Enforces HTTPS-only requests, bounded response size, and explicit user SaveFileDialog consent.
/// </summary>
[ClassInterface(ClassInterfaceType.AutoDual)]
[ComVisible(true)]
public sealed class HostBridge
{
    private const int MaxResponseBytes = 8 * 1024 * 1024;
    private static readonly HttpClient Http = new(new HttpClientHandler { AllowAutoRedirect = true })
    {
        Timeout = TimeSpan.FromSeconds(25),
    };

    private readonly Form _owner;

    public HostBridge(Form owner) => _owner = owner;

    public int version => 1;

    public async Task<string> httpRequest(string requestJson)
    {
        using var doc = JsonDocument.Parse(requestJson);
        var root = doc.RootElement;
        var methodName = root.GetProperty("method").GetString() ?? "GET";
        var url = root.GetProperty("url").GetString() ?? throw new InvalidOperationException("Missing URL");
        if (!Uri.TryCreate(url, UriKind.Absolute, out var uri) || uri.Scheme != Uri.UriSchemeHttps)
            throw new InvalidOperationException("HTTPS URLs only");

        var method = methodName == "POST" ? HttpMethod.Post : HttpMethod.Get;
        using var req = new HttpRequestMessage(method, uri);
        if (root.TryGetProperty("headers", out var headers) && headers.ValueKind == JsonValueKind.Object)
        {
            foreach (var prop in headers.EnumerateObject())
            {
                req.Headers.TryAddWithoutValidation(prop.Name, prop.Value.GetString() ?? string.Empty);
            }
        }
        if (method == HttpMethod.Post && root.TryGetProperty("body", out var body) && body.ValueKind == JsonValueKind.String)
        {
            req.Content = new StringContent(body.GetString() ?? string.Empty, Encoding.UTF8, "application/json");
        }

        using var res = await Http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead).ConfigureAwait(false);
        await using var stream = await res.Content.ReadAsStreamAsync().ConfigureAwait(false);
        using var ms = new MemoryStream();
        var buffer = new byte[16384];
        int read;
        while ((read = await stream.ReadAsync(buffer).ConfigureAwait(false)) > 0)
        {
            if (ms.Length + read > MaxResponseBytes)
                throw new InvalidOperationException("Response exceeds size limit");
            ms.Write(buffer, 0, read);
        }
        var text = Encoding.UTF8.GetString(ms.ToArray());
        return JsonSerializer.Serialize(new { status = (int)res.StatusCode, text });
    }

    public Task<bool> saveTextFile(string fileName, string content, string mimeType)
    {
        var tcs = new TaskCompletionSource<bool>();
        _owner.BeginInvoke(() =>
        {
            try
            {
                using var dialog = new SaveFileDialog
                {
                    FileName = Path.GetFileName(fileName),
                    Filter = mimeType == "application/json" ? "JSON (*.json)|*.json|All files (*.*)|*.*" : "All files (*.*)|*.*",
                    OverwritePrompt = true,
                };
                if (dialog.ShowDialog(_owner) != DialogResult.OK || string.IsNullOrWhiteSpace(dialog.FileName))
                {
                    tcs.SetResult(false);
                    return;
                }
                File.WriteAllText(dialog.FileName, content, new UTF8Encoding(false));
                tcs.SetResult(true);
            }
            catch (Exception ex)
            {
                tcs.SetException(ex);
            }
        });
        return tcs.Task;
    }
}
