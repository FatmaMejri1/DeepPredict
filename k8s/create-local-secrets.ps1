$ErrorActionPreference = "Stop"

$context = kubectl config current-context
if ($LASTEXITCODE -ne 0 -or $context -ne "docker-desktop") {
    throw "Select the docker-desktop Kubernetes context before creating the local Secret."
}

$envFile = Join-Path $PSScriptRoot "..\.env.docker"
if (-not (Test-Path -LiteralPath $envFile -PathType Leaf)) {
    throw "Required local file .env.docker was not found. Existing credentials were not changed."
}

$namespace = "deeppredict"
$existingNamespace = kubectl get namespace $namespace --ignore-not-found -o name
if ($LASTEXITCODE -ne 0) {
    throw "Could not check the Kubernetes namespace."
}
if (-not $existingNamespace) {
    kubectl create namespace $namespace
    if ($LASTEXITCODE -ne 0) {
        throw "Could not create the Kubernetes namespace."
    }
}

kubectl create secret generic deeppredict-runtime `
    --namespace $namespace `
    "--from-env-file=$envFile"
if ($LASTEXITCODE -ne 0) {
    throw "Secret creation failed. Existing Kubernetes Secrets were not overwritten."
}
