const { exec } = require('child_process');
const os = require('os');
const screenshot = require('screenshot-desktop');
const path = require('path');
const fs = require('fs');
const si = require('systeminformation');

const logAction = (msg) => {
  const logFile = path.join(__dirname, 'system_actions.log');
  const time = new Date().toISOString();
  fs.appendFileSync(logFile, `[${time}] ${msg}\n`);
  console.log(`[LOG] ${msg}`);
};

const runPS = (cmd) => new Promise((resolve) => {
  exec(`powershell.exe -Command "${cmd}"`, (error, stdout) => {
    resolve({ error, stdout: stdout.trim() });
  });
});

const openedAppsTracker = new Set(); // Track apps ELI opens

const parseSystemCommand = (fullInput) => {
  const clauses = fullInput.split(/ and | then |, /);
  let intents = [];

  for (const input of clauses) {
    const check = (pattern) => input.match(pattern);

    // Connectivity
    if (check(/turn (on|off)(?: the)? wifi|wifi (on|off)/)) {
      const state = check(/turn (on|off)(?: the)? wifi/)?.[1] || check(/wifi (on|off)/)?.[1];
      intents.push({ action: 'WIFI_TOGGLE', payload: state, requiresConfirmation: false });
      continue;
    }
    if (check(/turn (on|off)(?: the)? bluetooth|bluetooth (on|off)/)) {
      const state = check(/turn (on|off)(?: the)? bluetooth/)?.[1] || check(/bluetooth (on|off)/)?.[1];
      intents.push({ action: 'BLUETOOTH_TOGGLE', payload: state, requiresConfirmation: false });
      continue;
    }

    // File Operations
    if (check(/open (?:file|folder)(?: the)? (.+)/) || check(/open (?:the )?(.+) folder/)) {
      intents.push({ action: 'OPEN_PATH', payload: check(/open (?:file|folder)(?: the)? (.+)/)?.[1] || check(/open (?:the )?(.+) folder/)?.[1], requiresConfirmation: false });
      continue;
    }
    if (check(/create (?:a )?folder (.+)/)){ intents.push({ action: 'CREATE_FOLDER', payload: check(/create (?:a )?folder (.+)/)[1], requiresConfirmation: false }); continue; }
    if (check(/delete (?:the )?file (.+)/)){ intents.push({ action: 'DELETE_FILE', payload: check(/delete (?:the )?file (.+)/)[1], requiresConfirmation: true }); continue; }
    if (check(/show (?:my )?files/)){ intents.push({ action: 'SHOW_FILES', requiresConfirmation: false }); continue; }

    // Application & Web Control
    if (check(/send (?:a )?message to (.+) on whatsapp saying (.+)/)) {
      const match = check(/send (?:a )?message to (.+) on whatsapp saying (.+)/);
      intents.push({ action: 'WHATSAPP_MSG', payload: { name: match[1], msg: match[2] }, requiresConfirmation: false });
      continue;
    }
    if (check(/open (?:chat with )?(.+) on whatsapp/)) {
      intents.push({ action: 'WHATSAPP_CHAT', payload: check(/open (?:chat with )?(.+) on whatsapp/)[1], requiresConfirmation: false });
      continue;
    }
    if (check(/open (instagram|linkedin|youtube|github|twitter|facebook)/)) {
      intents.push({ action: 'OPEN_WEBSITE', payload: check(/open (instagram|linkedin|youtube|github|twitter|facebook)/)[1], requiresConfirmation: false });
      continue;
    }
    if (check(/close (?:the )?all apps(?: that)?(?: you| he)? opened/)) {
      intents.push({ action: 'CLOSE_ALL_OPENED', requiresConfirmation: false });
      continue;
    }
    if (check(/open (.+)/) && !check(/open (?:file|folder)(?: the)? (.+)/) && !check(/open (?:the )?(.+) folder/)) {
      const app = check(/open (.+)/)[1].trim(); 
      intents.push({ action: 'OPEN_APP', payload: app, requiresConfirmation: false });
      continue;
    }
    if (check(/close (.+)/)){ intents.push({ action: 'CLOSE_APP', payload: check(/close (.+)/)[1], requiresConfirmation: false }); continue; }
    if (check(/minimize all( windows)?|show desktop/)){ intents.push({ action: 'MINIMIZE_ALL', requiresConfirmation: false }); continue; }
    if (check(/minimize (?:the )?(?:screen|window|app)/)){ intents.push({ action: 'MINIMIZE_WINDOW', requiresConfirmation: false }); continue; }
    if (check(/maximize (?:the )?(?:screen|window|app)/)){ intents.push({ action: 'MAXIMIZE_WINDOW', requiresConfirmation: false }); continue; }

    // System Commands
    if (check(/battery status|system status/)){ intents.push({ action: 'BATTERY_STATUS', requiresConfirmation: false }); continue; }
    if (check(/(?:set|keep|change)(?: the)? volume(?: to| at| is)? (\d+)/)) {
      intents.push({ action: 'VOLUME_SET', payload: check(/(?:set|keep|change)(?: the)? volume(?: to| at| is)? (\d+)/)[1], requiresConfirmation: false });
      continue;
    }
    if (check(/(increase|decrease)(?: the)? volume/)){ intents.push({ action: check(/(increase|decrease)(?: the)? volume/)[1] === 'increase' ? 'VOLUME_UP' : 'VOLUME_DOWN', requiresConfirmation: false }); continue; }
    if (check(/volume (up|down)/)){ intents.push({ action: check(/volume (up|down)/)[1] === 'up' ? 'VOLUME_UP' : 'VOLUME_DOWN', requiresConfirmation: false }); continue; }
    if (check(/mute/)){ intents.push({ action: 'VOLUME_MUTE', requiresConfirmation: false }); continue; }
    if (check(/take (?:a )?screenshot/)){ intents.push({ action: 'TAKE_SCREENSHOT', requiresConfirmation: false }); continue; }
    if (check(/lock (my )?computer|lock screen/)){ intents.push({ action: 'LOCK_COMPUTER', requiresConfirmation: false }); continue; }
    
    if (check(/(?:set|keep|change)(?: the)? brightness(?: to| at| is)? (\d+)/)) {
      intents.push({ action: 'BRIGHTNESS_SET', payload: check(/(?:set|keep|change)(?: the)? brightness(?: to| at| is)? (\d+)/)[1], requiresConfirmation: false });
      continue;
    }
    if (check(/(increase|decrease)(?: the)? brightness/)){ intents.push({ action: check(/(increase|decrease)(?: the)? brightness/)[1] === 'increase' ? 'BRIGHTNESS_UP' : 'BRIGHTNESS_DOWN', requiresConfirmation: false }); continue; }
    if (check(/brightness (up|down)/)){ intents.push({ action: check(/brightness (up|down)/)[1] === 'up' ? 'BRIGHTNESS_UP' : 'BRIGHTNESS_DOWN', requiresConfirmation: false }); continue; }

    // Media
    if (check(/play song|pause song|play media|pause media|play|pause/i) && !check(/play (.+) on/i) && check(/play (.+)/i) === null) { 
      intents.push({ action: 'MEDIA_PLAY_PAUSE', requiresConfirmation: false }); 
      continue; 
    }
    if (check(/play (.+) on spotify/i)) {
      intents.push({ action: 'PLAY_SPOTIFY', payload: check(/play (.+) on spotify/i)[1].trim(), requiresConfirmation: false });
      continue;
    }
    if (check(/play (.+) on youtube/i)) {
      intents.push({ action: 'PLAY_YOUTUBE', payload: check(/play (.+) on youtube/i)[1].trim(), requiresConfirmation: false });
      continue;
    }
    if (check(/play (.+)/i) && !check(/song|media/i)) {
      // Default fallback if no platform is mentioned
      intents.push({ action: 'PLAY_YOUTUBE', payload: check(/play (.+)/i)[1].trim(), requiresConfirmation: false });
      continue;
    }
    if (check(/next song/)){ intents.push({ action: 'MEDIA_NEXT', requiresConfirmation: false }); continue; }
    if (check(/previous song/)){ intents.push({ action: 'MEDIA_PREV', requiresConfirmation: false }); continue; }

    // Dangerous
    if (check(/shutdown/)){ intents.push({ action: 'SHUTDOWN', requiresConfirmation: true }); continue; }
    if (check(/restart computer|reboot/)){ intents.push({ action: 'RESTART', requiresConfirmation: true }); continue; }
    if (check(/sleep/)){ intents.push({ action: 'SLEEP', requiresConfirmation: true }); continue; }
  }

  return intents.length > 0 ? intents : null;
};

const executeSystemCommand = async (action, payload) => {
  try {
    switch (action) {
      case 'WIFI_TOGGLE': {
        const state = payload === 'off' ? 'Off' : 'On';
        const scriptPath = path.join(__dirname, 'toggle_radio.ps1');
        await runPS(`& "${scriptPath}" -Type WiFi -State ${state}`);
        return `Your Wi-Fi has been gracefully turned ${payload}.`;
      }
      case 'BLUETOOTH_TOGGLE': {
        const state = payload === 'off' ? 'Off' : 'On';
        const scriptPath = path.join(__dirname, 'toggle_radio.ps1');
        await runPS(`& "${scriptPath}" -Type Bluetooth -State ${state}`);
        return `Your Bluetooth has been gracefully turned ${payload}.`;
      }
      case 'OPEN_PATH': {
        await runPS(`Invoke-Item "$env:USERPROFILE\\Desktop\\${payload}" -ErrorAction SilentlyContinue`);
        return `Opening ${payload}.`;
      }
      case 'CREATE_FOLDER': {
        await runPS(`New-Item -Path "$env:USERPROFILE\\Desktop\\${payload}" -ItemType Directory`);
        return `Folder ${payload} has been created on your desktop.`;
      }
      case 'DELETE_FILE': {
        await runPS(`Add-Type -AssemblyName Microsoft.VisualBasic; [Microsoft.VisualBasic.FileIO.FileSystem]::DeleteFile("$env:USERPROFILE\\Desktop\\${payload}", 'UIOption.OnlyErrorDialogs', 'RecycleOption.SendToRecycleBin')`);
        return `File ${payload} has been moved to the recycle bin.`;
      }
      case 'SHOW_FILES': {
        await runPS(`explorer.exe`);
        return `Opening File Explorer.`;
      }
      case 'OPEN_WEBSITE': {
        const sites = {
          instagram: 'https://instagram.com',
          linkedin: 'https://linkedin.com',
          youtube: 'https://youtube.com',
          github: 'https://github.com',
          twitter: 'https://twitter.com',
          facebook: 'https://facebook.com'
        };
        await runPS(`Start-Process "${sites[payload]}"`);
        return `Opening ${payload} in your browser.`;
      }
      case 'WHATSAPP_CHAT': {
        const psScript = `Start-Process "whatsapp:"; Start-Sleep -Seconds 2; $wshell = New-Object -ComObject wscript.shell; $wshell.SendKeys('^f'); Start-Sleep -Milliseconds 500; $wshell.SendKeys('${payload}'); Start-Sleep -Milliseconds 800; $wshell.SendKeys('{ENTER}')`;
        await runPS(psScript);
        return `Opening WhatsApp chat with ${payload}.`;
      }
      case 'WHATSAPP_MSG': {
        const psScript = `Start-Process "whatsapp:"; Start-Sleep -Seconds 2; $wshell = New-Object -ComObject wscript.shell; $wshell.SendKeys('^f'); Start-Sleep -Milliseconds 500; $wshell.SendKeys('${payload.name}'); Start-Sleep -Milliseconds 800; $wshell.SendKeys('{ENTER}'); Start-Sleep -Milliseconds 800; $wshell.SendKeys('${payload.msg}'); Start-Sleep -Milliseconds 200; $wshell.SendKeys('{ENTER}')`;
        await runPS(psScript);
        return `Message successfully sent to ${payload.name} on WhatsApp.`;
      }
      case 'CLOSE_ALL_OPENED': {
        if (openedAppsTracker.size === 0) return `I haven't opened any apps to close recently.`;
        for (const app of openedAppsTracker) {
          const processName = app.replace('.exe', '');
          await runPS(`Stop-Process -Name "${processName}" -Force -ErrorAction SilentlyContinue`);
        }
        openedAppsTracker.clear();
        return `Closed all apps that I had previously opened for you.`;
      }
      case 'OPEN_APP': {
        const appMap = {
          chrome: 'chrome.exe', notepad: 'notepad.exe', calculator: 'calc.exe',
          spotify: 'spotify.exe', edge: 'msedge.exe', word: 'winword.exe', excel: 'excel.exe',
          'vs code': 'code', vscode: 'code', whatsapp: 'whatsapp:'
        };
        const targetExe = appMap[payload] || payload;
        openedAppsTracker.add(targetExe);
        await runPS(`Start-Process "${targetExe}"`);
        return `Opening ${payload}.`;
      }
      case 'CLOSE_APP': {
        await runPS(`Stop-Process -Name ${payload} -Force -ErrorAction SilentlyContinue`);
        return `Closing ${payload}.`;
      }
      case 'MINIMIZE_ALL': {
        await runPS(`(New-Object -ComObject Shell.Application).MinimizeAll()`);
        return `Minimizing all windows.`;
      }
      case 'MINIMIZE_WINDOW': {
        const scriptPath = path.join(__dirname, 'window_control.ps1');
        await runPS(`& "${scriptPath}" -Action Minimize`);
        return `Minimized the active window.`;
      }
      case 'MAXIMIZE_WINDOW': {
        const scriptPath = path.join(__dirname, 'window_control.ps1');
        await runPS(`& "${scriptPath}" -Action Maximize`);
        return `Maximized the active window.`;
      }
      case 'BATTERY_STATUS': {
        const battery = await si.battery();
        if (battery.hasBattery) return `Your battery is at ${battery.percent} percent.`;
        return `Running on AC power.`;
      }
      case 'VOLUME_UP': {
        await runPS(`$obj = new-object -com wscript.shell; $obj.SendKeys([char]175)`);
        return `Increasing volume.`;
      }
      case 'VOLUME_DOWN': {
        await runPS(`$obj = new-object -com wscript.shell; $obj.SendKeys([char]174)`);
        return `Decreasing volume.`;
      }
      case 'VOLUME_SET': {
        const scriptPath = path.join(__dirname, 'set_volume.ps1');
        await runPS(`& "${scriptPath}" -Level ${payload}`);
        return `Audio volume correctly set to ${payload} percent.`;
      }
      case 'VOLUME_MUTE': {
        await runPS(`$obj = new-object -com wscript.shell; $obj.SendKeys([char]173)`);
        return `Toggled mute.`;
      }
      case 'TAKE_SCREENSHOT': {
        const picPath = path.join(os.homedir(), 'Desktop', `screenshot-${Date.now()}.jpg`);
        await screenshot({ format: 'jpg' }).then((img) => fs.writeFileSync(picPath, img));
        return `Screenshot taken and saved to your desktop.`;
      }
      case 'LOCK_COMPUTER': {
        await runPS(`rundll32.exe user32.dll,LockWorkStation`);
        return `Locking your screen.`;
      }
      case 'BRIGHTNESS_SET': {
        await runPS(`(Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightnessMethods).WmiSetBrightness(1, ${payload})`);
        return `Screen brightness set to ${payload} percent.`;
      }
      case 'BRIGHTNESS_UP': {
        await runPS(`(Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightnessMethods).WmiSetBrightness(1, 100)`);
        return `Brightness increased.`;
      }
      case 'BRIGHTNESS_DOWN': {
        await runPS(`(Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightnessMethods).WmiSetBrightness(1, 20)`);
        return `Screen dimmed.`;
      }
      case 'MEDIA_PLAY_PAUSE': {
        await runPS(`$obj = new-object -com wscript.shell; $obj.SendKeys([char]179)`);
        return `Media toggled.`;
      }
      case 'PLAY_SPOTIFY': {
        await runPS(`Start-Process "spotify:search:${encodeURIComponent(payload)}"`);
        return `Trying to play ${payload} on Spotify.`;
      }
      case 'PLAY_YOUTUBE': {
        await runPS(`Start-Process "https://duckduckgo.com/?q=!youtube+${encodeURIComponent(payload)}"`);
        return `Searching for ${payload} on YouTube.`;
      }
      case 'MEDIA_NEXT': {
        await runPS(`$obj = new-object -com wscript.shell; $obj.SendKeys([char]176)`);
        return `Next track.`;
      }
      case 'MEDIA_PREV': {
        await runPS(`$obj = new-object -com wscript.shell; $obj.SendKeys([char]177)`);
        return `Previous track.`;
      }
      case 'SHUTDOWN': {
        await runPS(`shutdown /s /t 0`);
        return `Shutting down now. Goodbye.`;
      }
      case 'RESTART': {
        await runPS(`shutdown /r /t 0`);
        return `Restarting the system.`;
      }
      case 'SLEEP': {
        await runPS(`rundll32.exe powrprof.dll,SetSuspendState 0,1,0`);
        return `Going to sleep.`;
      }
      default:
        return `Unknown command.`;
    }
  } catch (error) {
    console.error('System Action Execution Error:', error);
    return `An error occurred while executing the system command.`;
  }
};

module.exports = { parseSystemCommand, executeSystemCommand, logAction };
