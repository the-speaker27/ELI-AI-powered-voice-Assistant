param(
    [Parameter(Mandatory=$true)]
    [string]$Action
)

$code = @'
using System;
using System.Runtime.InteropServices;

public class WindowManager {
    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
    
    [DllImport("user32.dll")]
    public static extern IntPtr GetForegroundWindow();
}
'@

try {
    Add-Type -TypeDefinition $code -ErrorAction SilentlyContinue
    $hwnd = [WindowManager]::GetForegroundWindow()
    
    if ($Action -ieq 'Minimize') {
        [WindowManager]::ShowWindow($hwnd, 6) # SW_MINIMIZE
        Write-Output "Minimized."
    } elseif ($Action -ieq 'Maximize') {
        [WindowManager]::ShowWindow($hwnd, 3) # SW_MAXIMIZE
        Write-Output "Maximized."
    } else {
        Write-Output "Unknown action."
    }
} catch {
    Write-Output "Error: $_"
}
