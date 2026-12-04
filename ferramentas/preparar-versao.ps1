<#
  PREPARAR UMA VERSÃO DO BAHLIFE PARA O LAUNCHER

  Faz o zip do jogo, calcula o SHA-256 e escreve o version.json.
  No fim, a pasta "publicar" tem os 2 arquivos para subir na Hostinger.

  Exemplo (no PowerShell, dentro da pasta do launcher):
    .\ferramentas\preparar-versao.ps1 -PastaDoJogo "C:\Users\pc\Documents\bah-life\build\windows" -Versao 0.1.0 -Novidades "Primeira versão beta!"

  Parâmetros:
    -PastaDoJogo   pasta com o BahLife.exe e o BahLife.pck exportados pelo Godot
    -Versao        número da versão, como 0.1.0 (sempre maior que a anterior)
    -Novidades     texto que aparece no launcher (use `n para pular linha)
    -Exe           nome do .exe (padrão: BahLife.exe)
    -Endereco      endereço da pasta no site (padrão: https://bahlifegame.com.br/launcher)
    -Saida         onde gravar os arquivos (padrão: pasta "publicar")
#>
param(
  [Parameter(Mandatory = $true)][string]$PastaDoJogo,
  [Parameter(Mandatory = $true)][string]$Versao,
  [string]$Novidades = "",
  [string]$Exe = "BahLife.exe",
  [string]$Endereco = "https://bahlifegame.com.br/launcher",
  [string]$Saida = ""
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression.FileSystem

if (-not $Saida) { $Saida = Join-Path (Split-Path $PSScriptRoot -Parent) "publicar" }
$PastaDoJogo = (Resolve-Path $PastaDoJogo).Path

if ($Versao -notmatch '^\d{1,6}(\.\d{1,6}){0,3}$') {
  throw "A versão precisa ser como 0.1.0 (só números e pontos)."
}
if (-not (Test-Path (Join-Path $PastaDoJogo $Exe) -PathType Leaf)) {
  throw "Não achei o $Exe dentro de $PastaDoJogo. Exporte o jogo do Godot primeiro."
}

New-Item -ItemType Directory -Force -Path $Saida | Out-Null
$nomeZip = "BahLife-$Versao.zip"
$zip = Join-Path $Saida $nomeZip
if (Test-Path $zip) { Remove-Item $zip -Force }

Write-Host "Fazendo o zip de $PastaDoJogo ..."
# O conteúdo da pasta vai para a raiz do zip (sem a pasta por fora).
[System.IO.Compression.ZipFile]::CreateFromDirectory(
  $PastaDoJogo, $zip, [System.IO.Compression.CompressionLevel]::Optimal, $false)

Write-Host "Calculando o SHA-256 ..."
$hash = (Get-FileHash -Algorithm SHA256 -Path $zip).Hash.ToLower()

$info = [ordered]@{
  versao    = $Versao
  url       = "$($Endereco.TrimEnd('/'))/$nomeZip"
  sha256    = $hash
  exe       = $Exe
  novidades = $Novidades.Replace('`n', "`n")
}
$json = $info | ConvertTo-Json
# UTF-8 sem BOM, para os acentos chegarem certinho.
[System.IO.File]::WriteAllText((Join-Path $Saida "version.json"), $json, (New-Object System.Text.UTF8Encoding($false)))

$tamanho = "{0:N1} MB" -f ((Get-Item $zip).Length / 1MB)
Write-Host ""
Write-Host "Pronto! Arquivos em: $Saida" -ForegroundColor Green
Write-Host "  $nomeZip ($tamanho)"
Write-Host "  version.json"
Write-Host "  SHA-256: $hash"
Write-Host ""
Write-Host "Agora suba os dois na pasta /launcher/ da Hostinger: PRIMEIRO o zip, DEPOIS o version.json." -ForegroundColor Yellow
