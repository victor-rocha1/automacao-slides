<#
.SYNOPSIS
  Cria o atalho "Apresentações" na área de trabalho e no menu Iniciar.

.DESCRIPTION
  O atalho abre o app web do sistema numa janela própria (modo aplicativo do
  Chrome ou do Edge, sem barra de endereço), com ícone próprio.
  Use o navegador em que você já está conectado à sua conta Google.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File ferramentas/criar_atalho.ps1 -Url "https://script.google.com/macros/s/XXXX/exec"
#>
param(
  [Parameter(Mandatory = $true)][string]$Url,
  [ValidateSet('auto', 'chrome', 'edge')][string]$Navegador = 'auto',
  [string]$Nome = 'Apresentações'
)

$ErrorActionPreference = 'Stop'

if ($Url -notmatch '^https://script\.google\.com/') {
  throw "Endereço inesperado: $Url (deve ser o link do app web, https://script.google.com/macros/s/.../exec)."
}

function Find-Navegador([string]$qual) {
  $chrome = @(
    (Join-Path ${env:ProgramFiles} 'Google/Chrome/Application/chrome.exe'),
    (Join-Path ${env:ProgramFiles(x86)} 'Google/Chrome/Application/chrome.exe'),
    (Join-Path $env:LOCALAPPDATA 'Google/Chrome/Application/chrome.exe')
  )
  $edge = @(
    (Join-Path ${env:ProgramFiles(x86)} 'Microsoft/Edge/Application/msedge.exe'),
    (Join-Path ${env:ProgramFiles} 'Microsoft/Edge/Application/msedge.exe')
  )
  $candidatos = switch ($qual) { 'chrome' { $chrome } 'edge' { $edge } default { $chrome + $edge } }
  foreach ($c in $candidatos) { if ($c -and (Test-Path $c)) { return $c } }
  throw 'Chrome ou Edge não encontrado.'
}

# Ícone: quadrado vinho com uma cruz branca, salvo como .ico (PNG embutido).
function New-Icone([string]$destino) {
  Add-Type -AssemblyName System.Drawing
  $t = 256
  $bmp = New-Object System.Drawing.Bitmap $t, $t
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.Clear([System.Drawing.Color]::Transparent)
  $raio = 48
  $caminho = New-Object System.Drawing.Drawing2D.GraphicsPath
  $caminho.AddArc(0, 0, $raio, $raio, 180, 90)
  $caminho.AddArc($t - $raio, 0, $raio, $raio, 270, 90)
  $caminho.AddArc($t - $raio, $t - $raio, $raio, $raio, 0, 90)
  $caminho.AddArc(0, $t - $raio, $raio, $raio, 90, 90)
  $caminho.CloseFigure()
  $g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 159, 51, 52))), $caminho)
  $branco = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)
  $g.FillRectangle($branco, 112, 40, 32, 176)   # haste
  $g.FillRectangle($branco, 64, 84, 128, 32)    # travessa
  $g.Dispose()
  $ms = New-Object System.IO.MemoryStream
  $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  $png = $ms.ToArray()
  $fs = [System.IO.File]::Create($destino)
  $w = New-Object System.IO.BinaryWriter $fs
  $w.Write([UInt16]0); $w.Write([UInt16]1); $w.Write([UInt16]1)          # cabeçalho ICO
  $w.Write([Byte]0); $w.Write([Byte]0); $w.Write([Byte]0); $w.Write([Byte]0) # 256x256, sem paleta
  $w.Write([UInt16]1); $w.Write([UInt16]32)                               # planos, bits
  $w.Write([UInt32]$png.Length); $w.Write([UInt32]22)                     # tamanho, deslocamento
  $w.Write($png)
  $w.Close()
}

$exe = Find-Navegador $Navegador
$pasta = Join-Path $env:LOCALAPPDATA 'AutomacaoSlides'
New-Item -ItemType Directory -Force $pasta | Out-Null
$icone = Join-Path $pasta 'apresentacoes.ico'
New-Icone $icone

$shell = New-Object -ComObject WScript.Shell
$destinos = @(
  [Environment]::GetFolderPath('Desktop'),
  (Join-Path ([Environment]::GetFolderPath('Programs')) '')
)
foreach ($d in $destinos) {
  $lnk = $shell.CreateShortcut((Join-Path $d "$Nome.lnk"))
  $lnk.TargetPath = $exe
  $lnk.Arguments = "--app=`"$Url`""
  $lnk.IconLocation = "$icone,0"
  $lnk.Description = 'Gerar apresentações de Noite de Louvor e Missa no Google Slides'
  $lnk.Save()
  Write-Output "Atalho criado: $(Join-Path $d "$Nome.lnk")"
}
Write-Output "Navegador: $exe"
