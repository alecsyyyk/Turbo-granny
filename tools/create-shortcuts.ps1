# Creates "Turbo Granny" shortcuts on the Desktop and in the Start menu,
# so the pet starts with a double-click, without a terminal.
# Run once:  npm run shortcut
#
# If the packaged app exists (npm run package), the shortcut opens "Turbo Granny.exe".
# Otherwise it starts the development version through Electron.

$root = Split-Path -Parent $PSScriptRoot
$packaged = Join-Path $root 'dist\Turbo Granny-win32-x64\Turbo Granny.exe'
$electron = Join-Path $root 'node_modules\electron\dist\electron.exe'
$icon = Join-Path $root 'assets\icon.ico'

if (Test-Path $packaged) {
    $target = $packaged; $arguments = ''; $workDir = Split-Path -Parent $packaged; $icon = $packaged
} elseif (Test-Path $electron) {
    $target = $electron; $arguments = '"' + $root + '"'; $workDir = $root
} else {
    Write-Error "Run 'npm install' (and optionally 'npm run package') in $root first."
    exit 1
}

$shell = New-Object -ComObject WScript.Shell
$folders = @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))

foreach ($dir in $folders) {
    $file = Join-Path $dir 'Turbo Granny.lnk'
    $lnk = $shell.CreateShortcut($file)
    $lnk.TargetPath = $target
    $lnk.Arguments = $arguments
    $lnk.WorkingDirectory = $workDir
    $lnk.IconLocation = "$icon,0"
    $lnk.Description = 'Turbo Granny desktop pet'
    $lnk.Save()
    Write-Output "Created: $file -> $target"
}
