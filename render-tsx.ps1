$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()

$projectRoot = if ([string]::IsNullOrWhiteSpace($PSScriptRoot)) {
  (Get-Location).Path
} else {
  $PSScriptRoot
}

$engineRoot = Join-Path $projectRoot 'video-engine'

function Write-Header {
  Clear-Host
  Write-Host ''
  Write-Host '  ============================================================' -ForegroundColor DarkMagenta
  Write-Host '              НЕЙРОНОВО TSX VIDEO RENDER' -ForegroundColor Magenta
  Write-Host '                 НЕЙРОНОВО.РФ' -ForegroundColor Magenta
  Write-Host '          Перетащите файл или укажите путь вручную' -ForegroundColor Magenta
  Write-Host '  ============================================================' -ForegroundColor DarkMagenta
  Write-Host ''
}

function Pause-Exit {
  Write-Host ''
  Read-Host 'Нажмите Enter для выхода'
}

function Test-CommandExists {
  param([Parameter(Mandatory = $true)][string]$Name)
  return [bool](Get-Command $Name -ErrorAction SilentlyContinue)
}

function Invoke-CheckedCommand {
  param(
    [Parameter(Mandatory = $true)][string]$FilePath,
    [Parameter(Mandatory = $true)][string[]]$Arguments
  )

  & $FilePath @Arguments
  if ($LASTEXITCODE -ne 0) {
    throw "Команда завершилась с ошибкой: $FilePath $($Arguments -join ' ')"
  }
}

function Read-Default {
  param(
    [Parameter(Mandatory = $true)][string]$Prompt,
    [Parameter(Mandatory = $true)][string]$Default
  )

  $value = Read-Host "$Prompt [$Default]"
  if ([string]::IsNullOrWhiteSpace($value)) {
    return $Default
  }

  return $value.Trim()
}

function Read-MenuChoice {
  param(
    [Parameter(Mandatory = $true)][string]$Prompt,
    [Parameter(Mandatory = $true)][string[]]$Allowed,
    [Parameter(Mandatory = $true)][string]$Default
  )

  while ($true) {
    $value = Read-Default -Prompt $Prompt -Default $Default
    if ($Allowed -contains $value) {
      return $value
    }

    Write-Host "Неверный выбор. Доступно: $($Allowed -join ', ')." -ForegroundColor Red
  }
}

function Resolve-TsxInput {
  param([Parameter(Mandatory = $true)][string]$RawPath)

  $cleanPath = $RawPath.Trim().Trim('"')
  if ([string]::IsNullOrWhiteSpace($cleanPath)) {
    throw 'Путь к TSX-файлу не указан.'
  }

  $candidate = if ([System.IO.Path]::IsPathRooted($cleanPath)) {
    $cleanPath
  } else {
    Join-Path $projectRoot $cleanPath
  }

  if (-not (Test-Path -LiteralPath $candidate -PathType Leaf)) {
    throw "TSX-файл не найден: $candidate"
  }

  $resolved = (Resolve-Path -LiteralPath $candidate).Path
  $extension = [System.IO.Path]::GetExtension($resolved).ToLowerInvariant()
  if ($extension -notin @('.tsx', '.ts', '.txt')) {
    throw "Нужен файл .tsx, .ts или .txt, получен: $resolved"
  }

  return $resolved
}

function New-OutputPath {
  param(
    [Parameter(Mandatory = $true)][string]$InputPath,
    [Parameter(Mandatory = $true)][string]$Format
  )

  $baseName = [System.IO.Path]::GetFileNameWithoutExtension($InputPath)
  $safeBaseName = $baseName -replace '[^\p{L}\p{Nd}_-]+', '_'
  $timestamp = Get-Date -Format 'yyyy-MM-dd_HH-mm-ss'
  return Join-Path $projectRoot "$safeBaseName`_$timestamp.$Format"
}

function Read-RenderOptions {
  Write-Host ''
  Write-Host 'Настройки рендера:' -ForegroundColor Magenta
  Write-Host '  1. Использовать данные из файла compositionConfig - по умолчанию'
  Write-Host '  2. Задать параметры вручную'

  $mode = Read-MenuChoice -Prompt 'Выберите режим' -Allowed @('1', '2') -Default '1'
  if ($mode -eq '1') {
    return @()
  }

  Write-Host ''
  Write-Host 'Формат:' -ForegroundColor Magenta
  Write-Host '  1. MP4  - H.264'
  Write-Host '  2. WebM - VP9'
  Write-Host '  3. MOV  - ProRes'
  $formatChoice = Read-MenuChoice -Prompt 'Выберите формат' -Allowed @('1', '2', '3') -Default '1'
  $format = switch ($formatChoice) {
    '1' { 'mp4' }
    '2' { 'webm' }
    '3' { 'mov' }
  }

  Write-Host ''
  Write-Host 'FPS:' -ForegroundColor Magenta
  Write-Host '  1. 24'
  Write-Host '  2. 30 - по умолчанию'
  Write-Host '  3. 50'
  Write-Host '  4. 60'
  $fpsChoice = Read-MenuChoice -Prompt 'Выберите FPS' -Allowed @('1', '2', '3', '4') -Default '2'
  $fps = switch ($fpsChoice) {
    '1' { '24' }
    '2' { '30' }
    '3' { '50' }
    '4' { '60' }
  }

  $duration = Read-Default -Prompt 'Длительность в секундах' -Default '5'
  $width = Read-Default -Prompt 'Ширина' -Default '1920'
  $height = Read-Default -Prompt 'Высота' -Default '1080'

  return @(
    "--format=$format",
    "--fps=$fps",
    "--duration=$duration",
    "--width=$width",
    "--height=$height"
  )
}

try {
  Set-Location -LiteralPath $projectRoot
  Write-Header

  if (-not (Test-Path -LiteralPath $engineRoot -PathType Container)) {
    throw "Папка video-engine не найдена: $engineRoot"
  }

  if (-not (Test-CommandExists 'node')) {
    throw 'Node.js не найден. Установите Node.js LTS: https://nodejs.org/'
  }

  if (-not (Test-CommandExists 'npm')) {
    throw 'npm не найден. Проверьте установку Node.js.'
  }

  if (-not (Test-CommandExists 'ffmpeg')) {
    throw 'FFmpeg не найден в PATH. Установите FFmpeg и перезапустите терминал.'
  }

  $inputFromDrag = $env:TRX_TSX_INPUT
  if ([string]::IsNullOrWhiteSpace($inputFromDrag)) {
    $inputFromDrag = Read-Host 'Введите путь или имя TSX-файла'
  }

  $inputFile = Resolve-TsxInput -RawPath $inputFromDrag
  $renderOptions = Read-RenderOptions
  $selectedFormat = 'mp4'
  foreach ($option in $renderOptions) {
    if ($option.StartsWith('--format=')) {
      $selectedFormat = $option.Substring('--format='.Length)
    }
  }
  $outputFile = New-OutputPath -InputPath $inputFile -Format $selectedFormat

  Push-Location -LiteralPath $engineRoot
  try {
    if (-not (Test-Path -LiteralPath 'node_modules' -PathType Container)) {
      Write-Host 'Устанавливаю зависимости video-engine...' -ForegroundColor Yellow
      Invoke-CheckedCommand -FilePath 'npm' -Arguments @('install')
    }

    if (-not (Test-Path -LiteralPath 'dist/render.js' -PathType Leaf)) {
      Write-Host 'Собираю video-engine...' -ForegroundColor Yellow
      Invoke-CheckedCommand -FilePath 'npm' -Arguments @('run', 'build')
    }

    Write-Host ''
    Write-Host 'Файл:' -ForegroundColor Cyan
    Write-Host "  $inputFile"
    Write-Host 'Результат:' -ForegroundColor Cyan
    Write-Host "  $outputFile"
    Write-Host ''
    if ($renderOptions.Count -eq 0) {
      Write-Host 'Параметры fps, durationInSeconds, width, height берутся из compositionConfig.' -ForegroundColor DarkGray
    } else {
      Write-Host 'Параметры заданы вручную и переопределяют compositionConfig.' -ForegroundColor DarkGray
    }
    Write-Host ''

    $nodeArguments = @(
      'dist/render.js',
      "--input=$inputFile",
      '--format=mp4',
      "--output=$outputFile"
    )

    if ($renderOptions.Count -gt 0) {
      $nodeArguments = @(
        'dist/render.js',
        "--input=$inputFile",
        "--output=$outputFile"
      ) + $renderOptions
    }

    Invoke-CheckedCommand -FilePath 'node' -Arguments $nodeArguments
  } finally {
    Pop-Location
  }

  Write-Host ''
  Write-Host 'Готово. Видео сохранено:' -ForegroundColor Green
  Write-Host "  $outputFile" -ForegroundColor Green
  Pause-Exit
  exit 0
} catch {
  Write-Host ''
  Write-Host "Ошибка: $($_.Exception.Message)" -ForegroundColor Red
  Pause-Exit
  exit 1
}
