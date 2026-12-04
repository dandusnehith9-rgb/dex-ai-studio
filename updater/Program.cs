using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Reflection;
using System.Security.Cryptography;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Win32;

internal static class Program
{
    const string Repository = "https://github.com/" + UpdateChannel.Repository;
    const string MainName = "DEX AI Studio.exe";

    [STAThread]
    static int Main(string[] args)
    {
        bool check = args.Length == 1 && args[0] == "--check";
        try {
            if (check) {
                ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
                var request = (HttpWebRequest)WebRequest.Create("https://api.github.com/repos/" + UpdateChannel.Repository + "/releases/latest");
                request.UserAgent = "DEX-AI-Studio-Updater";
                request.Accept = "application/vnd.github+json";
                request.Timeout = 4500;
                request.ReadWriteTimeout = 4500;
                request.AllowAutoRedirect = false;
                using (var response = (HttpWebResponse)request.GetResponse())
                using (var stream = response.GetResponseStream())
                using (var text = new StreamReader(stream)) Console.Out.Write(text.ReadToEnd());
                return 0;
            }
            if (args.Length == 0) { OpenStudio(); return 0; }
            if (args.Length != 6 || args[0] != "--apply") throw new ArgumentException("Unsupported updater arguments.");
            Apply(args[1], int.Parse(args[2]), args[3], args[4], args[5]);
            return 0;
        } catch (Exception e) {
            if (check) Console.Error.WriteLine(e.Message);
            else MessageBox.Show(e.Message, "DEX AI Studio update", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }

    static void OpenStudio()
    {
        string directory = AppDomain.CurrentDomain.BaseDirectory;
        foreach (string name in new[] {MainName, "DEX-AI-Studio-Portable.exe"}) {
            string sibling = Path.Combine(directory, name);
            if (File.Exists(sibling)) { Start(sibling, "--check-for-update"); return; }
        }
        foreach (RegistryKey hive in new[] {Registry.CurrentUser, Registry.LocalMachine}) {
            using (var uninstall = hive.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall")) {
                if (uninstall == null) continue;
                foreach (string id in uninstall.GetSubKeyNames()) {
                    using (var key = uninstall.OpenSubKey(id)) {
                        string name = key == null ? null : key.GetValue("DisplayName") as string;
                        if (!String.Equals(name, "DEX AI Studio", StringComparison.OrdinalIgnoreCase) && !String.Equals(name, "DEX AI STUDIOS", StringComparison.OrdinalIgnoreCase)) continue;
                        var folder = key.GetValue("InstallLocation") as string;
                        if (String.IsNullOrEmpty(folder)) continue;
                        var file = Path.Combine(folder, MainName);
                        if (File.Exists(file)) { Start(file, "--check-for-update"); return; }
                    }
                }
            }
        }
        if (MessageBox.Show("DEX AI Studio was not found. Open the official Windows downloads?", "DEX AI Studio", MessageBoxButtons.YesNo, MessageBoxIcon.Information) == DialogResult.Yes)
            Process.Start(Repository + "/releases/latest");
    }

    static Process Start(string file, string arguments)
    {
        return Process.Start(new ProcessStartInfo(file, arguments) {
            UseShellExecute = true, WorkingDirectory = Path.GetDirectoryName(file)
        });
    }

    static void Apply(string edition, int pid, string file, string target, string digest)
    {
        if (edition != "Portable" && edition != "Setup") throw new ArgumentException("Unknown package edition.");
        file = Path.GetFullPath(file);
        target = Path.GetFullPath(target);
        if (!File.Exists(target) || !String.Equals(Path.GetExtension(target), ".exe", StringComparison.OrdinalIgnoreCase))
            throw new IOException("The current DEX executable was not found.");
        if (!String.Equals(Path.GetDirectoryName(file), Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location), StringComparison.OrdinalIgnoreCase))
            throw new IOException("Invalid update staging directory.");
        // Wait for the app and its SQLite handles to close before touching the installation.
        try {
            using (Process parent = Process.GetProcessById(pid))
                if (!parent.WaitForExit(90000)) throw new IOException("DEX AI Studio is still open. The update was not applied.");
        } catch (ArgumentException) { /* The original process has already exited. */ }

        using (var input = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.Read))
        using (var sha = SHA256.Create()) {
            string actual = BitConverter.ToString(sha.ComputeHash(input)).Replace("-", "").ToLowerInvariant();
            if (actual != digest) throw new IOException("The staged download failed its SHA256 check. Your installation was not changed.");
            if (edition == "Setup") {
                // NSIS requires /D to be the last argument, unquoted even when it contains spaces.
                using (var installer = Start(file, "/S --updated /D=" + Path.GetDirectoryName(target))) {
                    installer.WaitForExit();
                    if (installer.ExitCode != 0) throw new IOException("The Windows installer exited with code " + installer.ExitCode + ". Run the installer from the release page to retry.");
                }
                Start(target, "");
            } else {
                // Stage on the same volume, including when the portable app lives on a USB drive.
                string next = target + "." + Guid.NewGuid().ToString("N") + ".new";
                string previous = next + ".bak";
                try {
                    input.Position = 0;
                    using (var output = new FileStream(next, FileMode.CreateNew, FileAccess.Write, FileShare.None)) input.CopyTo(output);
                    for (int attempt = 0; ; attempt++) {
                        try { File.Replace(next, target, previous); break; }
                        catch (IOException) { if (attempt >= 99) throw; Thread.Sleep(200); }
                    }
                    try { Start(target, ""); }
                    catch { File.Replace(previous, target, null); throw; }
                    File.Delete(previous);
                } finally { if (File.Exists(next)) File.Delete(next); }
            }
        }
        File.Delete(file);
    }
}
