package io.github.indigodev.homewally;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.firebase.appcheck.FirebaseAppCheck;
import com.google.firebase.appcheck.playintegrity.PlayIntegrityAppCheckProviderFactory;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.net.ssl.HttpsURLConnection;

/** Keep the attestation token out of WebView scripts, plugin results and logs. */
@CapacitorPlugin(name = "WeatherAccess")
public class WeatherAccessPlugin extends Plugin {
    private static final String ENDPOINT = "https://homewally-weather-nmutelcwaq-ey.a.run.app/weather";
    private final ExecutorService network = Executors.newFixedThreadPool(2);
    private FirebaseAppCheck check;

    @PluginMethod
    public void request(PluginCall call) {
        String body = call.getString("body");
        if (body == null || body.length() > 1024) {
            call.reject("Invalid weather request");
            return;
        }
        try {
            if (check == null) {
                check = FirebaseAppCheck.getInstance();
                check.installAppCheckProviderFactory(PlayIntegrityAppCheckProviderFactory.getInstance(), false);
            }
            check.getAppCheckToken(false).addOnCompleteListener(network, task -> {
                if (!task.isSuccessful()) {
                    call.reject("Weather attestation unavailable");
                    return;
                }
                send(call, body, task.getResult().getToken());
            });
        } catch (RuntimeException unavailable) {
            call.reject("Weather authentication unavailable");
        }
    }

    private void send(PluginCall call, String body, String token) {
        HttpsURLConnection connection = null;
        try {
            connection = (HttpsURLConnection) new URL(ENDPOINT).openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setConnectTimeout(6000);
            connection.setReadTimeout(15000);
            connection.setRequestMethod("POST");
            connection.setRequestProperty("Content-Type", "application/json");
            connection.setRequestProperty("X-Firebase-AppCheck", token);
            connection.setDoOutput(true);
            try (OutputStream out = connection.getOutputStream()) {
                out.write(body.getBytes(StandardCharsets.UTF_8));
            }
            int status = connection.getResponseCode();
            if (status != 200) {
                call.reject("Weather HTTP " + status);
                return;
            }
            try (InputStream in = connection.getInputStream(); ByteArrayOutputStream bytes = new ByteArrayOutputStream()) {
                byte[] buffer = new byte[8192];
                int n;
                while ((n = in.read(buffer)) != -1) {
                    if (bytes.size() + n > 512 * 1024) throw new java.io.IOException();
                    bytes.write(buffer, 0, n);
                }
                JSObject result = new JSObject();
                result.put("json", bytes.toString("UTF-8"));
                call.resolve(result);
            }
        } catch (Exception unavailable) {
            call.reject("Weather request failed");
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    @Override
    protected void handleOnDestroy() {
        network.shutdownNow();
    }
}
