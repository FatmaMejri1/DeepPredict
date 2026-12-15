param(
    [string]$HostUrl = "http://127.0.0.1:8081",
    [ValidateRange(1, 500)]
    [int]$Users = 1,
    [ValidateRange(0.01, 100)]
    [double]$SpawnRate = 0.1,
    [string]$RunTime = "30s",
    [ValidateSet("MIXED", "IT_PRO", "OPERATOR", "SYSADMIN")]
    [string]$Role = "SYSADMIN",
    [ValidateSet(1, 2)]
    [int]$TaskCount = 1,
    [ValidateRange(1024, 65535)]
    [int]$WebPort = 8089,
    [switch]$WebUI
)

$ErrorActionPreference = "Stop"
$credentialVariables = @(
    "LOCUST_IT_PRO_USER", "LOCUST_IT_PRO_PASS",
    "LOCUST_OPERATOR_USER", "LOCUST_OPERATOR_PASS",
    "LOCUST_SYSADMIN_USER", "LOCUST_SYSADMIN_PASS"
)
$previousLocustTags = [Environment]::GetEnvironmentVariable("LOCUST_TAGS", "Process")
$previousLocustUserClasses = [Environment]::GetEnvironmentVariable("LOCUST_USER_CLASSES", "Process")
$previousCredentialValues = @{}
foreach ($name in $credentialVariables) {
    $previousCredentialValues[$name] = [Environment]::GetEnvironmentVariable($name, "Process")
}

try {
    $parsedHost = [Uri]$HostUrl
    if ($parsedHost.Scheme -notin @("http", "https")) {
        throw "HostUrl must use HTTP or HTTPS."
    }
}
catch {
    throw "Invalid HostUrl '$HostUrl'. Use a URL such as http://127.0.0.1:8081."
}

$python = Join-Path $PSScriptRoot "venv\Scripts\python.exe"
if (-not (Test-Path -LiteralPath $python)) {
    $pythonCommand = Get-Command python -ErrorAction SilentlyContinue
    if (-not $pythonCommand) {
        throw "Python was not found. Activate the backend venv or install Python."
    }
    $python = $pythonCommand.Source
}

& $python -m locust --version *> $null
if ($LASTEXITCODE -ne 0) {
    throw "Locust is not installed in this Python environment. From backend run: python -m pip install -r requirements-locust.txt"
}

function Set-LocustRoleCredentials {
    param(
        [Parameter(Mandatory = $true)][string]$Role,
        [Parameter(Mandatory = $true)][string]$UserVariable,
        [Parameter(Mandatory = $true)][string]$PasswordVariable
    )

    $username = Read-Host "$Role username"
    if ([string]::IsNullOrWhiteSpace($username)) {
        throw "$Role username cannot be empty."
    }

    $securePassword = Read-Host "$Role password" -AsSecureString
    if ($securePassword.Length -eq 0) {
        throw "$Role password cannot be empty."
    }

    [Environment]::SetEnvironmentVariable($UserVariable, $username.Trim(), "Process")
    [Environment]::SetEnvironmentVariable(
        $PasswordVariable,
        [System.Net.NetworkCredential]::new("", $securePassword).Password,
        "Process"
    )
}

$roleDefinitions = @{
    IT_PRO = @{ Class = "ITProUser"; UserVariable = "LOCUST_IT_PRO_USER"; PasswordVariable = "LOCUST_IT_PRO_PASS" }
    OPERATOR = @{ Class = "OperatorUser"; UserVariable = "LOCUST_OPERATOR_USER"; PasswordVariable = "LOCUST_OPERATOR_PASS" }
    SYSADMIN = @{ Class = "SysAdminUser"; UserVariable = "LOCUST_SYSADMIN_USER"; PasswordVariable = "LOCUST_SYSADMIN_PASS" }
}

try {
    $rolesToPrompt = if ($Role -eq "MIXED") { @("IT_PRO", "OPERATOR", "SYSADMIN") } else { @($Role) }
    foreach ($roleName in $rolesToPrompt) {
        $definition = $roleDefinitions[$roleName]
        Set-LocustRoleCredentials $roleName $definition.UserVariable $definition.PasswordVariable
    }

    $arguments = @(
        "-m", "locust",
        "-f", (Join-Path $PSScriptRoot "locustfile.py"),
        "--host", $HostUrl
    )

    if ($WebUI) {
        $arguments += @("--web-host", "127.0.0.1", "--web-port", $WebPort.ToString())
        Write-Host "Starting Locust UI at http://127.0.0.1:$WebPort (target: $HostUrl)."
        Write-Host "Set users and spawn rate in the browser; close Locust to clear the temporary credential variables."
    }
    else {
        $reportPrefix = Join-Path $env:TEMP ("deeppredict-locust-{0}" -f (Get-Date -Format "yyyyMMdd-HHmmss"))
        $arguments += @(
            "--headless",
            "--users", $Users.ToString(),
            "--spawn-rate", $SpawnRate.ToString([Globalization.CultureInfo]::InvariantCulture),
            "--run-time", $RunTime,
            "--csv", $reportPrefix,
            "--html", "$reportPrefix.html"
        )
        Write-Host "Running $Users users against $HostUrl. Locust reports will be written under the Windows temp directory."
    }

    $selectedUserClasses = if ($Role -eq "MIXED") {
        # Keep the original 5:3:1 role weights; omit any focused smoke classes.
        "ITProUser OperatorUser SysAdminUser"
    }
    else {
        $roleDefinitions[$Role].Class
    }
    [Environment]::SetEnvironmentVariable("LOCUST_USER_CLASSES", $selectedUserClasses, "Process")
    $selectedTaskTags = if ($TaskCount -eq 1) { "drive-browse" } else { "drive-browse ai-health" }
    [Environment]::SetEnvironmentVariable("LOCUST_TAGS", $selectedTaskTags, "Process")
    Write-Host "Profile: $Role; available read-only task(s): $TaskCount; target: $HostUrl."

    & $python @arguments
    $locustExitCode = $LASTEXITCODE
    if (-not $WebUI) {
        $failuresPath = "${reportPrefix}_failures.csv"
        $statsPath = "${reportPrefix}_stats.csv"
        Write-Host "Locust report prefix: $reportPrefix"
        if (Test-Path -LiteralPath $failuresPath) {
            $failureRows = Import-Csv -LiteralPath $failuresPath
            if ($failureRows) {
                Write-Host "Failure details (already filtered by locust_diagnostics.py):"
                $failureRows | Select-Object name,error,occurrences | Format-Table -Wrap -AutoSize
            }
            else {
                Write-Host "No failed requests were recorded."
            }
        }
        else {
            Write-Host "Failure CSV was not produced; inspect the Locust summary above."
        }
        if (Test-Path -LiteralPath $statsPath) {
            Write-Host "Statistics CSV: $statsPath"
        }
    }
    if ($locustExitCode -ne 0) {
        throw "Locust exited with code $locustExitCode."
    }
}
finally {
    foreach ($name in $credentialVariables) {
        [Environment]::SetEnvironmentVariable($name, $previousCredentialValues[$name], "Process")
    }
    [Environment]::SetEnvironmentVariable("LOCUST_TAGS", $previousLocustTags, "Process")
    [Environment]::SetEnvironmentVariable("LOCUST_USER_CLASSES", $previousLocustUserClasses, "Process")
}
