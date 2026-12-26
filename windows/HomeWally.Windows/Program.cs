using System.Diagnostics;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Windows.Forms;

namespace HomeWally.Windows;

internal static class Program
{
    private const string VirtualHost = "homewally.local";
    private const string AppOriginPrefix = $"https://{VirtualHost}/";

    [STAThread]
    private static void Main()
    {
        ApplicationConfiguration.Initialize();
        var form = new Form
        {
            Text = "HomeWally",
            Width = 1280,
            Height = 800,
            StartPosition = FormStartPosition.CenterScreen,
        };
        var webView = new WebView2 { Dock = DockStyle.Fill };
        form.Controls.Add(webView);

        form.Load += async (_, _) =>
        {
            try
            {
                var dataDir = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "HomeWally",
                    "WebView2");
                var env = await CoreWebView2Environment.CreateAsync(null, dataDir);
                await webView.EnsureCoreWebView2Async(env);

                var wwwRoot = Path.Combine(AppContext.BaseDirectory, "wwwroot");
                webView.CoreWebView2.SetVirtualHostNameToFolderMapping(
                    VirtualHost,
                    wwwRoot,
                    CoreWebView2HostResourceAccessKind.DenyCors);

                // Keep top-level navigation strictly pinned to https://homewally.local/ so external pages
                // never run inside the privileged WebView2 context; open external https links in the OS browser.
                webView.CoreWebView2.NavigationStarting += (_, args) =>
                {
                    if (args.Uri.StartsWith(AppOriginPrefix, StringComparison.OrdinalIgnoreCase)) return;
                    args.Cancel = true;
                    OpenExternalHttps(args.Uri);
                };
                webView.CoreWebView2.NewWindowRequested += (_, args) =>
                {
                    args.Handled = true;
                    OpenExternalHttps(args.Uri);
                };

                var bridge = new HostBridge(form, () => webView.CoreWebView2?.Source ?? string.Empty);
                webView.CoreWebView2.AddHostObjectToScript("homewallyBridge", bridge);
                await webView.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(
                    "if (window.top === window && location.origin === 'https://homewally.local') {" +
                    "window.HomeWallyWindows = { version: 1, " +
                    "httpRequest: (j) => window.chrome.webview.hostObjects.homewallyBridge.httpRequest(j), " +
                    "saveTextFile: (n, c, m) => window.chrome.webview.hostObjects.homewallyBridge.saveTextFile(n, c, m) }; }");

                webView.CoreWebView2.Navigate($"{AppOriginPrefix}index.html");
            }
            catch (Exception ex)
            {
                MessageBox.Show(
                    form,
                    $"HomeWally could not initialize WebView2:\n{ex.Message}",
                    "HomeWally",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Error);
            }
        };

        Application.Run(form);
    }

    private static void OpenExternalHttps(string rawUri)
    {
        if (!Uri.TryCreate(rawUri, UriKind.Absolute, out var uri)) return;
        if (uri.Scheme != Uri.UriSchemeHttps && uri.Scheme != Uri.UriSchemeHttp) return;
        try
        {
            Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true });
        }
        catch
        {
            // ignore OS shell launch failures
        }
    }
}
