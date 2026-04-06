param(
    [Parameter(Mandatory=$true)]
    [int]$Level
)

$code = @'
using System.Runtime.InteropServices;

[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IAudioEndpointVolume {
    int f(); int g(); int h(); int i();
    int SetMasterVolumeLevelScalar(float fLevel, System.Guid pguidEventContext);
    int j(); int k(); int l(); int m(); int n();
    int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, System.Guid pguidEventContext);
    int GetMute(out bool pbMute);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IMMDevice {
    int Activate(ref System.Guid id, int clsCtx, int activationParams, out IAudioEndpointVolume aev);
}
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IMMDeviceEnumerator {
    int f();
    int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint);
}
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] public class MMDeviceEnumeratorComObject { }

public class AudioControl {
    public static void SetVolume(int volume) {
        IMMDeviceEnumerator de = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());
        IMMDevice dev;
        de.GetDefaultAudioEndpoint(0, 1, out dev);
        System.Guid aevGuid = typeof(IAudioEndpointVolume).GUID;
        IAudioEndpointVolume aev;
        dev.Activate(ref aevGuid, 23, 0, out aev);
        aev.SetMasterVolumeLevelScalar(volume / 100f, System.Guid.Empty);
    }
}
'@

try {
    Add-Type -TypeDefinition $code -ErrorAction SilentlyContinue
    [AudioControl]::SetVolume($Level)
    Write-Output "Volume set successfully to $Level%"
} catch {
    Write-Output "Failed to set volume."
}
