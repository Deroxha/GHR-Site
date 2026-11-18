<#
  ZECA — TI do notebook (Windows 10/11)
  Roda todo dia pelo Agendador de Tarefas (veja instalar-zeca.ps1).

  O que faz:
    1. Antivírus (Windows Defender): confere se está ligado, atualiza as assinaturas e roda verificação rápida.
    2. Firewall: confere se está ligado nas 3 redes.
    3. Disco: avisa se o C: estiver com menos de 15% livre.
    4. Windows Update: conta atualizações pendentes (não instala nada sozinho).
    5. BitLocker: informa se o disco está criptografado (proteção se o notebook for roubado).
    6. Backup: COPIA as pastas importantes para o destino escolhido (HD externo ou pasta do OneDrive/Google Drive).
       Usa robocopy SEM /MIR: nunca apaga nada no destino nem na origem.
  Gera um relatório em Documentos\Zeca-TI\AAAA-MM-DD.txt e mostra um alerta só se algo estiver errado.

  Não apaga arquivos, não desinstala programas, não muda configurações.
#>
param(
  # Para onde vai o backup. Ex.: "E:\Backup-Notebook" (HD externo) ou "$env:OneDrive\Backup-Notebook"
  [string]$DestinoBackup = "$env:OneDrive\Backup-Notebook",
  # Pastas copiadas no backup
  [string[]]$Pastas = @(
    [Environment]::GetFolderPath("MyDocuments"),
    [Environment]::GetFolderPath("Desktop"),
    [Environment]::GetFolderPath("MyPictures")
  )
)

$ErrorActionPreference = "Continue"
$hoje = Get-Date -Format "yyyy-MM-dd"
$pastaRelatorio = Join-Path ([Environment]::GetFolderPath("MyDocuments")) "Zeca-TI"
New-Item -ItemType Directory -Force -Path $pastaRelatorio | Out-Null
$relatorio = Join-Path $pastaRelatorio "$hoje.txt"
$problemas = New-Object System.Collections.Generic.List[string]
$linhas = New-Object System.Collections.Generic.List[string]
function Anota($texto) { $linhas.Add("$(Get-Date -Format 'HH:mm')  $texto"); Write-Host $texto }

Anota "=== Zeca — relatório de $hoje no $env:COMPUTERNAME ==="

# 1. Antivírus
try {
  $mp = Get-MpComputerStatus
  if (-not $mp.RealTimeProtectionEnabled) { $problemas.Add("Proteção em tempo real do Defender DESLIGADA") }
  Anota "Defender: tempo real=$($mp.RealTimeProtectionEnabled), assinaturas com $($mp.AntivirusSignatureAge) dia(s)"
  Update-MpSignature -ErrorAction SilentlyContinue
  Start-MpScan -ScanType QuickScan
  $ameacas = Get-MpThreatDetection | Where-Object { $_.InitialDetectionTime -gt (Get-Date).AddDays(-1) }
  if ($ameacas) { $problemas.Add("Defender encontrou $(@($ameacas).Count) ameaça(s) nas últimas 24h") }
  Anota "Verificação rápida concluída. Ameaças nas últimas 24h: $(@($ameacas).Count)"
} catch { Anota "Defender: não foi possível consultar ($($_.Exception.Message)). Outro antivírus instalado?" }

# 2. Firewall
try {
  $desligados = Get-NetFirewallProfile | Where-Object { -not $_.Enabled } | ForEach-Object Name
  if ($desligados) { $problemas.Add("Firewall desligado em: $($desligados -join ', ')") }
  Anota "Firewall: $(if ($desligados) { 'DESLIGADO em ' + ($desligados -join ', ') } else { 'ligado em todas as redes' })"
} catch { Anota "Firewall: não foi possível consultar" }

# 3. Disco
$c = Get-PSDrive -Name C
$livrePct = [math]::Round(100 * $c.Free / ($c.Used + $c.Free))
Anota "Disco C: $livrePct% livre ($([math]::Round($c.Free / 1GB)) GB)"
if ($livrePct -lt 15) { $problemas.Add("Disco C: com só $livrePct% livre") }

# 4. Windows Update (só conta)
try {
  $busca = (New-Object -ComObject Microsoft.Update.Session).CreateUpdateSearcher().Search("IsInstalled=0 and IsHidden=0")
  $n = $busca.Updates.Count
  Anota "Windows Update: $n atualização(ões) pendente(s)"
  if ($n -gt 0) { $problemas.Add("$n atualização(ões) do Windows pendente(s) — abra o Windows Update") }
} catch { Anota "Windows Update: não foi possível consultar" }

# 5. BitLocker
try {
  $bl = Get-BitLockerVolume -MountPoint "C:" -ErrorAction Stop
  Anota "BitLocker no C: $($bl.ProtectionStatus)"
  if ("$($bl.ProtectionStatus)" -ne "On") { $problemas.Add("Disco C: sem criptografia BitLocker (dados expostos se o notebook for roubado)") }
} catch { Anota "BitLocker: indisponível nesta edição do Windows ou sem permissão" }

# 6. Backup (só copia; nunca apaga)
$raizDestino = Split-Path $DestinoBackup -Qualifier -ErrorAction SilentlyContinue
if (-not $DestinoBackup -or ($raizDestino -and -not (Test-Path $raizDestino)) -or ($DestinoBackup -like "\Backup-Notebook")) {
  $problemas.Add("Backup não feito: destino '$DestinoBackup' indisponível (HD externo desconectado ou OneDrive ausente)")
  Anota "Backup: destino indisponível"
} else {
  foreach ($origem in $Pastas) {
    if (-not (Test-Path $origem)) { continue }
    $alvo = Join-Path $DestinoBackup (Split-Path $origem -Leaf)
    robocopy $origem $alvo /E /XO /R:1 /W:1 /NP /NFL /NDL /XJ /XD "node_modules" ".git" | Out-Null
    $cod = $LASTEXITCODE
    Anota "Backup de $(Split-Path $origem -Leaf): código robocopy $cod $(if ($cod -lt 8) { '(ok)' } else { '(FALHOU)' })"
    if ($cod -ge 8) { $problemas.Add("Backup de $(Split-Path $origem -Leaf) falhou (código $cod)") }
  }
}

# Relatório
if ($problemas.Count) {
  Anota ""
  Anota "ATENÇÃO:"
  $problemas | ForEach-Object { Anota " - $_" }
} else {
  Anota "Tudo certo. ✅"
}
$linhas | Set-Content -Path $relatorio -Encoding UTF8

if ($problemas.Count) {
  Add-Type -AssemblyName PresentationFramework
  [System.Windows.MessageBox]::Show(($problemas -join "`n") + "`n`nRelatório: $relatorio", "Zeca — TI do notebook", "OK", "Warning") | Out-Null
}
