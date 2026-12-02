// Single-file AirControl download. The PyInstaller bootloader fails with
// "Failed to import encodings module" before any app code runs if it unpacks
// into Temp and antivirus removes those files, or if PYTHONHOME points at
// another install. This launcher clears those variables, copies a one-folder
// build into %LOCALAPPDATA%\AirControl\app, then starts that copy.
using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;

static class Program
{
    const int TrailerLength = 44;

    static readonly string[] PythonVariables = {
        "PYTHONHOME",
        "PYTHONPATH",
        "PYTHONSTARTUP",
        "PYTHONEXECUTABLE",
        "PYTHONUSERBASE",
        "PYTHONINSPECT",
        "PYTHONLEGACYWINDOWSSTDIO",
        "_MEIPASS2",
        "_PYI_APPLICATION_HOME_DIR",
        "_PYI_ARCHIVE_FILE",
        "_PYI_PARENT_PROCESS_LEVEL"
    };

    [STAThread]
    static int Main()
    {
        try
        {
            return Run();
        }
        catch (Exception ex)
        {
            Fail("AirControl could not install.\n\n" + ex.Message);
            return 1;
        }
    }

    static int Run()
    {
        string self = Process.GetCurrentProcess().MainModule.FileName;
        byte[] expectedHash;
        long zipLength;
        if (!ReadTrailer(self, out expectedHash, out zipLength))
        {
            Fail("This AirControl download is incomplete or damaged. Download it again.");
            return 1;
        }

        string root = InstallRoot();
        string dest = Path.Combine(root, "app");
        string exe = Path.Combine(dest, "AirControl.exe");
        string stampPath = Path.Combine(dest, ".payload-sha256");
        string stamp = ToHex(expectedHash);

        if (!File.Exists(exe) || !StampMatches(stampPath, stamp))
        {
            if (!Install(self, dest, zipLength, expectedHash, stampPath, stamp))
                return 1;
        }

        ClearPythonEnvironment();
        ProcessStartInfo info = new ProcessStartInfo();
        info.FileName = exe;
        info.WorkingDirectory = dest;
        info.UseShellExecute = false;
        Process.Start(info);
        return 0;
    }

    static string InstallRoot()
    {
        string overridden = Environment.GetEnvironmentVariable("AIRCONTROL_INSTALL_DIR");
        if (!string.IsNullOrEmpty(overridden))
            return overridden;
        string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        if (string.IsNullOrEmpty(local))
            local = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
        return Path.Combine(local, "AirControl");
    }

    static bool Install(string self, string dest, long zipLength, byte[] expectedHash, string stampPath, string stamp)
    {
        string staging = dest + ".new";
        string zipPath = Path.Combine(Path.GetTempPath(), "AirControl-" + stamp.Substring(0, 12) + ".zip");
        try
        {
            DeleteDirectory(staging);
            Directory.CreateDirectory(staging);
            CopyZip(self, zipPath, zipLength, expectedHash);
            ZipFile.ExtractToDirectory(zipPath, staging);
            if (!File.Exists(Path.Combine(staging, "AirControl.exe")))
            {
                Fail("This AirControl download is incomplete or damaged. Download it again.");
                return false;
            }
            File.WriteAllText(Path.Combine(staging, ".payload-sha256"), stamp, Encoding.ASCII);

            string backup = dest + ".old";
            DeleteDirectory(backup);
            if (Directory.Exists(dest))
            {
                try
                {
                    Directory.Move(dest, backup);
                }
                catch (IOException)
                {
                    Fail("AirControl is already running. Close it, then start this file again.");
                    return false;
                }
            }
            Directory.Move(staging, dest);
            DeleteDirectory(backup);
            return File.Exists(Path.Combine(dest, "AirControl.exe")) && StampMatches(stampPath, stamp);
        }
        catch (InvalidDataException)
        {
            Fail("This AirControl download is incomplete or damaged. Download it again.");
            return false;
        }
        catch (UnauthorizedAccessException)
        {
            Fail("Windows security blocked AirControl from installing. Allow AirControl.exe and start it again.");
            return false;
        }
        catch (IOException ex)
        {
            Fail("AirControl could not finish installing. If Windows security quarantined it, allow AirControl.exe and start it again.\n\n" + ex.Message);
            return false;
        }
        finally
        {
            try
            {
                if (File.Exists(zipPath))
                    File.Delete(zipPath);
            }
            catch (IOException)
            {
            }
            catch (UnauthorizedAccessException)
            {
            }
        }
    }

    static void CopyZip(string self, string zipPath, long zipLength, byte[] expectedHash)
    {
        using (FileStream source = new FileStream(self, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (FileStream target = new FileStream(zipPath, FileMode.Create, FileAccess.Write, FileShare.None))
        using (SHA256 sha = SHA256.Create())
        {
            source.Seek(source.Length - TrailerLength - zipLength, SeekOrigin.Begin);
            byte[] buffer = new byte[1024 * 64];
            long remaining = zipLength;
            while (remaining > 0)
            {
                int ask = buffer.Length;
                if (remaining < ask)
                    ask = (int)remaining;
                int read = source.Read(buffer, 0, ask);
                if (read <= 0)
                    throw new InvalidDataException("The download ended early.");
                sha.TransformBlock(buffer, 0, read, buffer, 0);
                target.Write(buffer, 0, read);
                remaining -= read;
            }
            sha.TransformFinalBlock(buffer, 0, 0);
            if (!BytesEqual(sha.Hash, expectedHash))
                throw new InvalidDataException("damaged");
        }
    }

    static bool ReadTrailer(string path, out byte[] hash, out long zipLength)
    {
        hash = null;
        zipLength = 0;
        using (FileStream source = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        {
            if (source.Length < TrailerLength)
                return false;
            source.Seek(-TrailerLength, SeekOrigin.End);
            byte[] trailer = new byte[TrailerLength];
            if (ReadExact(source, trailer) != TrailerLength)
                return false;
            if (trailer[0] != (byte)'A' || trailer[1] != (byte)'C' || trailer[2] != (byte)'P' || trailer[3] != (byte)'Y')
                return false;
            zipLength = BitConverter.ToInt64(trailer, 36);
            if (zipLength <= 0 || zipLength > source.Length - TrailerLength)
                return false;
            hash = new byte[32];
            Buffer.BlockCopy(trailer, 4, hash, 0, 32);
            return true;
        }
    }

    static int ReadExact(Stream source, byte[] buffer)
    {
        int got = 0;
        while (got < buffer.Length)
        {
            int read = source.Read(buffer, got, buffer.Length - got);
            if (read <= 0)
                break;
            got += read;
        }
        return got;
    }

    static bool StampMatches(string path, string stamp)
    {
        try
        {
            if (!File.Exists(path))
                return false;
            return string.Equals(File.ReadAllText(path, Encoding.ASCII).Trim(), stamp, StringComparison.Ordinal);
        }
        catch (IOException)
        {
            return false;
        }
        catch (UnauthorizedAccessException)
        {
            return false;
        }
    }

    static void ClearPythonEnvironment()
    {
        for (int i = 0; i < PythonVariables.Length; i++)
            Environment.SetEnvironmentVariable(PythonVariables[i], null);
    }

    static void DeleteDirectory(string path)
    {
        if (Directory.Exists(path))
            Directory.Delete(path, true);
    }

    static bool BytesEqual(byte[] left, byte[] right)
    {
        if (left == null || right == null || left.Length != right.Length)
            return false;
        int diff = 0;
        for (int i = 0; i < left.Length; i++)
            diff |= left[i] ^ right[i];
        return diff == 0;
    }

    static string ToHex(byte[] bytes)
    {
        char[] chars = new char[bytes.Length * 2];
        const string hex = "0123456789abcdef";
        for (int i = 0; i < bytes.Length; i++)
        {
            chars[i * 2] = hex[bytes[i] >> 4];
            chars[i * 2 + 1] = hex[bytes[i] & 15];
        }
        return new string(chars);
    }

    static void Fail(string message)
    {
        MessageBox(message);
    }

    [System.Runtime.InteropServices.DllImport("user32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)]
    static extern int MessageBoxW(IntPtr owner, string text, string caption, uint type);

    static void MessageBox(string text)
    {
        MessageBoxW(IntPtr.Zero, text, "AirControl", 0x10);
    }
}
