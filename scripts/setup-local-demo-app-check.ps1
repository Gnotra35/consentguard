$ErrorActionPreference = 'Stop'

$workspace = Split-Path -Parent $PSScriptRoot
$configuration = Get-Content -LiteralPath (Join-Path $workspace '.env') -Raw | ConvertFrom-StringData
$projectId = $configuration.VITE_FIREBASE_PROJECT_ID
$appId = $configuration.VITE_FIREBASE_APP_ID

if (-not $projectId -or -not $appId) {
    throw 'Set VITE_FIREBASE_PROJECT_ID and VITE_FIREBASE_APP_ID in .env before running this script.'
}

$debugToken = [guid]::NewGuid().ToString()
$displayName = "ConsentGuard demo $(Get-Date -Format 'yyyyMMdd-HHmmss')"
$previousToken = $env:VITE_APPCHECK_DEBUG_TOKEN
$firebaseRunner = (Get-Command npx.cmd).Name

Push-Location -LiteralPath $workspace
try {
    Write-Host "Registering an App Check debug token for $projectId."
    $registrationOutput = & {
        $ErrorActionPreference = 'Continue'
        & $firebaseRunner --yes firebase-tools@latest appcheck:debugtokens:create $debugToken --project $projectId --app $appId --display-name $displayName --no-save-local --non-interactive
    } 2>&1
    if ($LASTEXITCODE -ne 0) {
        $safeOutput = ($registrationOutput | Out-String).Replace($debugToken, '[redacted]')
        throw "Firebase token registration failed.`n$safeOutput"
    }

    $env:VITE_APPCHECK_DEBUG_TOKEN = $debugToken
    & npm.cmd run build -- --outDir dist/local-demo
    if ($LASTEXITCODE -ne 0) {
        throw 'The local demo build failed.'
    }

    Write-Host "Private demo build ready at $(Join-Path $workspace 'dist/local-demo')."
} finally {
    $env:VITE_APPCHECK_DEBUG_TOKEN = $previousToken
    Pop-Location
}
