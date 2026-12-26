using System.Net;
using System.Net.Http;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using System.Windows.Forms;

namespace HomeWally.Windows;

/// <summary>
/// Native WebView2 bridge exposed only to https://homewally.local/ as window.HomeWallyWindows.
/// Enforces caller origin verification, HTTPS-only public targets (no loopback/private/link-local SSRF),
/// manual redirect validation, bounded response/file sizes, and explicit user SaveFileDialog consent.
/// </summary>
[ClassInterface(ClassInterfaceType.AutoDual)]
[ComVisible(true)]
public sealed class HostBridge
{
    private const string AllowedCallerPrefix = "https://homewally.local/";
    private const int MaxResponseBytes = 8 * 1024 * 1024;
    private const int MaxSaveTextBytes = 20 * 1024 * 1024;
    private const int MaxRedirects = 5;

    private static readonly HttpClient Http = new(new HttpClientHandler
    {
        AllowAutoRedirect = false,
        UseCookies = false,
    })
    {
        Timeout = TimeSpan.FromSeconds(30),
    };

    private readonly Form _owner;
    private readonly Func<string> _getSource;

    public HostBridge(Form owner, Func<string> getSource)
    {
        _owner = owner;
        _getSource = getSource;
    }

    public int version => 1;

    private void EnsureAllowedCallerOrigin()
    {
        string source = _owner.InvokeRequired ? (string)_owner.Invoke(_getSource) : _getSource();
        if (!source.StartsWith(AllowedCallerPrefix, StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("Bridge call denied for untrusted origin");
    }

    private static bool IsPrivateOrLoopback(IPAddress ip)
    {
        if (ip.IsIPv4MappedToIPv6) ip = ip.MapToIPv4();
        if (IPAddress.IsLoopback(ip) || ip.Equals(IPAddress.Any) || ip.Equals(IPAddress.IPv6Any)) return true;
        if (ip.AddressFamily == AddressFamily.InterNetwork)
        {
            var b = ip.GetAddressBytes();
            if (b[0] == 10 || b[0] == 127 || b[0] == 0) return true;
            if (b[0] == 169 && b[1] == 254) return true;
            if (b[0] == 172 && b[1] >= 16 && b[1] <= 31) return true;
            if (b[0] == 192 && b[1] == 168) return true;
            if (b[0] == 100 && b[1] >= 64 && b[1] <= 127) return true;
            return false;
        }
        if (ip.AddressFamily == AddressFamily.InterNetworkV6)
        {
            if (ip.IsIPv6LinkLocal || ip.IsIPv6SiteLocal || ip.IsIPv6Multicast) return true;
            var b = ip.GetAddressBytes();
            if ((b[0] & 0xfe) == 0xfc) return true; // fc00::/7 ULA
        }
        return false;
    }

    private static async Task<Uri> ValidatePublicHttpsUriAsync(string rawUrl, CancellationToken ct)
    {
        if (!Uri.TryCreate(rawUrl, UriKind.Absolute, out var uri) || uri.Scheme != Uri.UriSchemeHttps)
            throw new InvalidOperationException("HTTPS URLs only");
        if (!string.IsNullOrEmpty(uri.UserInfo))
            throw new InvalidOperationException("URL credentials are not allowed");
        if (!uri.IsDefaultPort && uri.Port != 443)
            throw new InvalidOperationException("Only default HTTPS port 443 is allowed");
        var host = uri.DnsSafeHost.ToLowerInvariant();
        if (string.IsNullOrEmpty(host) || host == "localhost" || host.EndsWith(".localhost") || host.EndsWith(".local") || host.EndsWith(".internal"))
            throw new InvalidOperationException("Local hostnames are not allowed");
        if (IPAddress.TryParse(host, out var literalIp))
        {
            if (IsPrivateOrLoopback(literalIp))
                throw new InvalidOperationException("Private IP targets are not allowed");
            return uri;
        }
        var addresses = await Dns.GetHostAddressesAsync(host, ct).ConfigureAwait(false);
        if (addresses.Length == 0 || addresses.Any(IsPrivateOrLoopback))
            throw new InvalidOperationException("Target resolves to a private or unreachable address");
        return uri;
    }

    public async Task<string> httpRequest(string requestJson)
    {
        EnsureAllowedCallerOrigin();
        using var doc = JsonDocument.Parse(requestJson);
        var root = doc.RootElement;
        var methodName = (root.GetProperty("method").GetString() ?? "GET").ToUpperInvariant();
        if (methodName != "GET" && methodName != "POST")
            throw new InvalidOperationException("Unsupported HTTP method");
        var rawUrl = root.GetProperty("url").GetString() ?? throw new InvalidOperationException("Missing URL");
        var timeoutMs = 15_000;
        if (root.TryGetProperty("timeoutMs", out var tProp) && tProp.TryGetInt32(out var parsedTimeout))
            timeoutMs = Math.Clamp(parsedTimeout, 1_000, 25_000);

        var customHeaders = new List<(string Name, string Value)>();
        if (root.TryGetProperty("headers", out var headers) && headers.ValueKind == JsonValueKind.Object)
        {
            foreach (var prop in headers.EnumerateObject())
            {
                if (prop.Value.ValueKind == JsonValueKind.String)
                    customHeaders.Add((prop.Name, prop.Value.GetString() ?? string.Empty));
            }
        }
        string? bodyText = null;
        if (methodName == "POST" && root.TryGetProperty("body", out var body) && body.ValueKind == JsonValueKind.String)
            bodyText = body.GetString() ?? string.Empty;

        using var cts = new CancellationTokenSource(timeoutMs);
        var currentUri = await ValidatePublicHttpsUriAsync(rawUrl, cts.Token).ConfigureAwait(false);
        var initialOrigin = currentUri.GetLeftPart(UriPartial.Authority);
        var currentMethod = methodName == "POST" ? HttpMethod.Post : HttpMethod.Get;

        HttpResponseMessage? finalRes = null;
        try
        {
            for (var hop = 0; hop <= MaxRedirects; hop++)
            {
                using var req = new HttpRequestMessage(currentMethod, currentUri);
                var sameOrigin = string.Equals(currentUri.GetLeftPart(UriPartial.Authority), initialOrigin, StringComparison.OrdinalIgnoreCase);
                foreach (var (name, value) in customHeaders)
                {
                    // Strip sensitive auth/access headers when redirected to a different origin.
                    if (!sameOrigin && (name.Equals("Authorization", StringComparison.OrdinalIgnoreCase) ||
                                        name.Equals("X-Access-Key", StringComparison.OrdinalIgnoreCase) ||
                                        name.Equals("Cookie", StringComparison.OrdinalIgnoreCase)))
                        continue;
                    req.Headers.TryAddWithoutValidation(name, value);
                }
                if (currentMethod == HttpMethod.Post && bodyText is not null)
                    req.Content = new StringContent(bodyText, Encoding.UTF8, "application/json");

                var res = await Http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, cts.Token).ConfigureAwait(false);
                var code = (int)res.StatusCode;
                if (code >= 300 && code < 400 && res.Headers.Location is { } location)
                {
                    var nextRaw = location.IsAbsoluteUri ? location.AbsoluteUri : new Uri(currentUri, location).AbsoluteUri;
                    res.Dispose();
                    if (hop == MaxRedirects) throw new InvalidOperationException("Too many redirects");
                    currentUri = await ValidatePublicHttpsUriAsync(nextRaw, cts.Token).ConfigureAwait(false);
                    if (code is 301 or 302 or 303)
                    {
                        currentMethod = HttpMethod.Get;
                        bodyText = null;
                    }
                    continue;
                }
                finalRes = res;
                break;
            }

            if (finalRes is null) throw new InvalidOperationException("No HTTP response received");
            await using var stream = await finalRes.Content.ReadAsStreamAsync(cts.Token).ConfigureAwait(false);
            using var ms = new MemoryStream();
            var buffer = new byte[16384];
            int read;
            while ((read = await stream.ReadAsync(buffer, cts.Token).ConfigureAwait(false)) > 0)
            {
                if (ms.Length + read > MaxResponseBytes)
                    throw new InvalidOperationException("Response exceeds size limit");
                ms.Write(buffer, 0, read);
            }
            var text = Encoding.UTF8.GetString(ms.ToArray());
            return JsonSerializer.Serialize(new { status = (int)finalRes.StatusCode, text });
        }
        finally
        {
            finalRes?.Dispose();
        }
    }

    private static string SanitizeFileName(string? rawName)
    {
        var baseName = Path.GetFileName(rawName ?? string.Empty).Trim();
        var invalid = Path.GetInvalidFileNameChars();
        var cleaned = new string(baseName.Where(c => !invalid.Contains(c) && !char.IsControl(c)).ToArray()).Trim();
        return string.IsNullOrWhiteSpace(cleaned) ? "homewally-export.json" : cleaned[..Math.Min(cleaned.Length, 120)];
    }

    public Task<bool> saveTextFile(string fileName, string content, string mimeType)
    {
        EnsureAllowedCallerOrigin();
        if (content is null || Encoding.UTF8.GetByteCount(content) > MaxSaveTextBytes)
            throw new InvalidOperationException("File content exceeds maximum size limit");

        var safeName = SanitizeFileName(fileName);
        var tcs = new TaskCompletionSource<bool>();
        _owner.BeginInvoke(() =>
        {
            try
            {
                using var dialog = new SaveFileDialog
                {
                    FileName = safeName,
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
