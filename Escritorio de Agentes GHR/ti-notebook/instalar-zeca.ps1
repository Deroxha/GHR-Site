<#
  Instala o Zeca no Agendador de Tarefas do Windows (roda todo dia às 12:30).
  Como usar: clique com o botão direito no PowerShell → "Executar como administrador", depois:

    cd "CAMINHO\DA\PASTA\ti-notebook"
    powershell -ExecutionPolicy Bypass -File .\instalar-zeca.ps1 -DestinoBackup "E:\Backup-Notebook"

  Para remover:  Unregister-ScheduledTask -TaskName "Zeca - TI do notebook" -Confirm:$false
#>
param(
  [string]$DestinoBackup = "$env:OneDrive\Backup-Notebook",
  [string]$Horario = "12:30"
)

$script = Join-Path $PSScriptRoot "zeca-manutencao.ps1"
if (-not (Test-Path $script)) { throw "Não achei $script. Rode este instalador de dentro da pasta ti-notebook." }

$acao = New-ScheduledTaskAction -Execute "powershell.exe" `
  -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`" -DestinoBackup `"$DestinoBackup`""
$gatilho = New-ScheduledTaskTrigger -Daily -At $Horario
$config = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Hours 2)
$quem = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Highest

Register-ScheduledTask -TaskName "Zeca - TI do notebook" -Action $acao -Trigger $gatilho -Settings $config `
  -Principal $quem -Description "Antivírus, firewall, disco, atualizações e backup (Escritório GHR)" -Force | Out-Null

Write-Host "Zeca instalado: roda todo dia às $Horario (ou assim que o notebook ligar, se estiver desligado nesse horário)."
Write-Host "Backup vai para: $DestinoBackup"
Write-Host "Para testar agora: Start-ScheduledTask -TaskName 'Zeca - TI do notebook'"
