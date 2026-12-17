#Requires -Version 7.0
<#
.SYNOPSIS
    Scroll-safe full-resolution image downloader & sequential prompt sender for Gemini Web via Orca CLI.
.DESCRIPTION
    Bypasses Gemini Web's virtualized DOM (which hides older download buttons after ~4 generated images)
    by scrolling the chat container to the bottom, counting large AI-generated <img> elements
    (naturalWidth > 1000), verifying generation finished, clicking the latest full-size download button,
    copying the new image from Downloads to -RawDir, and optionally queuing the next prompt file.
.EXAMPLE
    pwsh -File gemini_tab_download.ps1 -TabId "<page-id>" -RawDir "Docs/VisualStyleExploration/Set/raw" -ExpectAiImgs 4 -SaveName "locomotion_idle_run" -NextPromptFile "prompts/02_air.txt"
#>
param(
    [Parameter(Mandatory)][string]$TabId,
    [Parameter(Mandatory)][string]$RawDir,
    [Parameter(Mandatory)][int]$ExpectAiImgs,
    [Parameter(Mandatory)][string]$SaveName,
    [string]$NextPromptFile = "",
    [int]$DownloadTimeoutSec = 20
)

$ErrorActionPreference = 'Stop'
if (-not (Test-Path $RawDir)) {
    New-Item -ItemType Directory -Force -Path $RawDir | Out-Null
}

# 1. Scroll chat container to bottom and count large AI-generated images (UA & EN alt text)
$js = "(() => { const sc = document.querySelector('infinite-scroller, main'); if (sc) sc.scrollTop = sc.scrollHeight; window.scrollTo(0, document.body.scrollHeight); const imgs = Array.from(document.querySelectorAll('img')).filter(i => i.naturalWidth > 1000 && i.alt && (i.alt.includes('ШІ') || i.alt.toLowerCase().includes('ai') || i.alt.toLowerCase().includes('generated'))); return imgs.length; })()"
$count = [int]((orca eval --page $TabId --expression $js --json | ConvertFrom-Json).result.result)
Write-Output "AI_IMG_COUNT=$count (expect >= $ExpectAiImgs)"

$snap = (orca snapshot --interactive --compact --page $TabId --json | ConvertFrom-Json).result.snapshot
$stopBtn = ($snap -split "`n") | Where-Object { $_ -match "Зупинити відповідь|Stop response" } | Select-Object -First 1
if ($stopBtn) {
    Write-Output "STILL_GENERATING: $stopBtn"
    exit 3
}
if ($count -lt $ExpectAiImgs) {
    $txt = (orca eval --page $TabId --expression "Array.from(document.querySelectorAll('model-response')).slice(-1).map(e => e.innerText).join('\n')" --json | ConvertFrom-Json).result.result
    Write-Output "NOT_READY_TEXT: $txt"
    exit 2
}

# 2. Click the latest visible full-size download button and capture the newly landed file
$dlBtns = @($snap -split "`n" | Where-Object { $_ -match "Завантажити зображення в повному розмірі|Download full size" })
if ($dlBtns.Count -eq 0) {
    throw "No full-size download button visible after scrolling Tab $TabId."
}
$lastRef = ($dlBtns[-1] -replace '.*ref=(e\d+).*', '$1')
$downloadsDir = Join-Path $env:USERPROFILE "Downloads"
$existing = @(Get-ChildItem $downloadsDir -File | Select-Object -ExpandProperty Name)

orca click --element $lastRef --page $TabId --json | Out-Null

$downloaded = $false
for ($i = 0; $i -lt $DownloadTimeoutSec; $i++) {
    Start-Sleep -Seconds 1
    $newFile = Get-ChildItem $downloadsDir -File | Where-Object {
        ($existing -notcontains $_.Name) -and ($_.Extension -in '.jpg', '.jpeg', '.png', '.webp') -and ($_.Length -gt 50000)
    } | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if ($newFile) {
        $dst = Join-Path $RawDir "$SaveName$($newFile.Extension)"
        Copy-Item $newFile.FullName $dst -Force
        Write-Output "DOWNLOADED $SaveName -> $dst ($($newFile.Length) bytes)"
        $downloaded = $true
        break
    }
}
if (-not $downloaded) {
    throw "Download timed out after ${DownloadTimeoutSec}s for $SaveName"
}

# 3. Optionally fill & send the next sequential prompt
if ($NextPromptFile -and (Test-Path $NextPromptFile)) {
    $snapNext = (orca snapshot --interactive --compact --page $TabId --json | ConvertFrom-Json).result.snapshot
    $boxLine = ($snapNext -split "`n") | Where-Object { $_ -match "Введіть запит для Gemini|Enter a prompt" } | Select-Object -First 1
    if (-not $boxLine) { throw "Prompt input box not found on Tab $TabId" }
    $boxRef = ($boxLine -replace '.*ref=(e\d+).*', '$1')
    Get-Content -Raw -Encoding UTF8 $NextPromptFile | orca fill --element $boxRef --value-stdin --page $TabId --json | Out-Null
    Start-Sleep -Milliseconds 600

    $snapSend = (orca snapshot --interactive --compact --page $TabId --json | ConvertFrom-Json).result.snapshot
    $sendLine = ($snapSend -split "`n") | Where-Object { $_ -match "Надіслати повідомлення|Send message" } | Select-Object -First 1
    if (-not $sendLine) { throw "Send button not found on Tab $TabId" }
    $sendRef = ($sendLine -replace '.*ref=(e\d+).*', '$1')
    orca click --element $sendRef --page $TabId --json | Out-Null
    Write-Output "SENT_NEXT $(Split-Path -Leaf $NextPromptFile) via $sendRef"
}
exit 0
