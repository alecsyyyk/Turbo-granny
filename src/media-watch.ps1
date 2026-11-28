# Watches Windows media playback (Spotify, browsers, players...) and prints
# "playing" or "stopped" whenever the state changes. Started by src/main.js.
# Only the playback state is read; nothing leaves the computer.
param([int]$IntervalMs = 2000, [int]$ParentPid = 0, [switch]$Once)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]

function Await($op, [Type]$resultType) {
    $task = $asTaskGeneric.MakeGenericMethod($resultType).Invoke($null, @($op))
    $task.Wait(-1) | Out-Null
    $task.Result
}

$mgrType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$manager = Await ($mgrType::RequestAsync()) $mgrType

function Test-Playing {
    foreach ($session in $manager.GetSessions()) {
        $status = $session.GetPlaybackInfo().PlaybackStatus
        if ("$status" -eq 'Playing') { return $true }
    }
    return $false
}

if ($Once) {
    if (Test-Playing) { 'playing' } else { 'stopped' }
    exit 0
}

$last = ''
while ($true) {
    # stop when the pet app is gone (e.g. closed from Task Manager)
    if ($ParentPid -and -not (Get-Process -Id $ParentPid -ErrorAction SilentlyContinue)) { exit 0 }
    try { $now = if (Test-Playing) { 'playing' } else { 'stopped' } } catch { $now = $last }
    if ($now -ne $last) {
        [Console]::Out.WriteLine($now)
        [Console]::Out.Flush()
        $last = $now
    }
    Start-Sleep -Milliseconds $IntervalMs
}
