# Levanta MySQL (puerto 3307) y la app (http://localhost:3000) en dos ventanas propias.
# Uso: clic derecho > "Ejecutar con PowerShell", o desde una terminal en la carpeta del proyecto:
#   powershell -ExecutionPolicy Bypass -File scripts\iniciar-demo.ps1

$ErrorActionPreference = "Stop"
$proyecto = Split-Path -Parent $PSScriptRoot
$mysqld = "C:\Program Files\MySQL\MySQL Server 8.4\bin\mysqld.exe"
$dataDir = Join-Path $env:LOCALAPPDATA "mysql-chat-generico\data"

function Test-Puerto($puerto) {
  (Test-NetConnection 127.0.0.1 -Port $puerto -WarningAction SilentlyContinue).TcpTestSucceeded
}

# 1) MySQL
if (Test-Puerto 3307) {
  Write-Host "MySQL ya esta corriendo en el puerto 3307."
} else {
  Write-Host "Iniciando MySQL..."
  Start-Process -FilePath $mysqld -ArgumentList "--datadir=`"$dataDir`"", "--port=3307", "--bind-address=127.0.0.1", "--console"
  for ($i = 0; $i -lt 30 -and -not (Test-Puerto 3307); $i++) { Start-Sleep 1 }
}

# 2) App (asegura Node en el PATH aunque la terminal se haya abierto antes de instalarlo)
if (Test-Puerto 3000) {
  Write-Host "La app ya esta corriendo en http://localhost:3000"
} else {
  Write-Host "Iniciando la app..."
  $path = [Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [Environment]::GetEnvironmentVariable("Path", "User")
  $cmd = "`$env:Path = '$path'; Set-Location '$proyecto'; npm run dev:app"
  Start-Process powershell -ArgumentList "-NoExit", "-Command", $cmd
  for ($i = 0; $i -lt 60 -and -not (Test-Puerto 3000); $i++) { Start-Sleep 1 }
}

if (Test-Puerto 3000) {
  Write-Host "Listo: abri http://localhost:3000 (admin@local.dev)"
} else {
  Write-Host "La app todavia esta arrancando; revisa su ventana."
}
