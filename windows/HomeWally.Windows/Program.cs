using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Windows.Forms;

namespace HomeWally.Windows;

internal static class Program
{
    private const string VirtualHost = "homewally.local";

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

            var bridge = new HostBridge(form);
            webView.CoreWebView2.AddHostObjectToScript("homewallyBridge", bridge);
            await webView.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(
                "window.HomeWallyWindows = { version: 1, " +
                "httpRequest: (j) => window.chrome.webview.hostObjects.homewallyBridge.httpRequest(j), " +
                "saveTextFile: (n, c, m) => window.chrome.webview.hostObjects.homewallyBridge.saveTextFile(n, c, m) };");

            webView.CoreWebView2.Navigate($"https://{VirtualHost}/index.html");
        };

        Application.Run(form);
    }
}
