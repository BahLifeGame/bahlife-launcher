<#
  CRIA UM "JOGO DE TESTE" PARA VALIDAR O LAUNCHER

  Gera um BahLife.exe de mentirinha (uma janela que diz a versão), faz o zip
  e o version.json, como se fosse o jogo de verdade.

  Teste no próprio PC (sem a Hostinger):
    .\teste\criar-jogo-de-teste.ps1 -Versao 0.1.0 -Local
    npm run teste

  Teste de verdade, pela Hostinger:
    .\teste\criar-jogo-de-teste.ps1 -Versao 0.1.0
    (depois suba os arquivos da pasta teste\saida para /launcher/)
#>
param(
  [string]$Versao = "0.1.0",
  [switch]$Local
)
$ErrorActionPreference = "Stop"

$aqui = $PSScriptRoot
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) { $csc = "$env:WINDIR\Microsoft.NET\Framework\v4.0.30319\csc.exe" }
if (-not (Test-Path $csc)) { throw "Não achei o compilador do .NET Framework (csc.exe) neste Windows." }

$pastaJogo = Join-Path $aqui "saida\jogo-$Versao"
if (Test-Path $pastaJogo) { Remove-Item $pastaJogo -Recurse -Force }
New-Item -ItemType Directory -Force -Path (Join-Path $pastaJogo "dados") | Out-Null

# Põe o número da versão no código e compila.
$codigo = (Get-Content (Join-Path $aqui "jogo-de-teste\JogoDeTeste.cs") -Raw -Encoding UTF8).Replace("__VERSAO__", $Versao)
$fonte = Join-Path $pastaJogo "JogoDeTeste.cs"
[System.IO.File]::WriteAllText($fonte, $codigo, (New-Object System.Text.UTF8Encoding($true)))
& $csc /nologo /target:winexe /out:"$pastaJogo\BahLife.exe" /r:System.Windows.Forms.dll /r:System.Drawing.dll $fonte
if ($LASTEXITCODE -ne 0) { throw "A compilação do jogo de teste falhou." }
Remove-Item $fonte
[System.IO.File]::WriteAllText((Join-Path $pastaJogo "dados\leia.txt"), "Arquivo de teste numa subpasta.")

$endereco = if ($Local) { "http://127.0.0.1:8765/launcher" } else { "https://bahlifegame.com.br/launcher" }
& (Join-Path (Split-Path $aqui -Parent) "ferramentas\preparar-versao.ps1") `
  -PastaDoJogo $pastaJogo -Versao $Versao -Endereco $endereco -Saida (Join-Path $aqui "saida") `
  -Novidades "Versão de TESTE $Versao do launcher.`nSe você está lendo isto, as novidades funcionam!"
