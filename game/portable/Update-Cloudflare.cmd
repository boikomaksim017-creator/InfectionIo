@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
echo Infection.io 0.5.0 / 0.6.0 / 0.6.1 / 0.6.2 / 0.7.0 / 0.8.0 / 0.8.1 / 0.8.2 / 0.8.3 -^> 0.8.4  /  infection-io-arena
powershell.exe -NoProfile -Command "$ErrorActionPreference='Stop'; if (-not $env:CLOUDFLARE_API_TOKEN) { $s=Read-Host 'Cloudflare API token (local only)' -AsSecureString; if ($s.Length -eq 0) { exit 1 }; $env:CLOUDFLARE_API_TOKEN=[System.Net.NetworkCredential]::new('cf',$s).Password }; node tools/cloudflare.mjs update; exit $LASTEXITCODE"
if errorlevel 1 echo Cloudflare operation failed.
pause
endlocal
