<#
.SYNOPSIS
    Non-hanging diagnostic script for fis_ai_engine (Windows PowerShell 5.1+).
    Each Docker check runs with a timeout so wedged container calls do not freeze the terminal.
#>

param(
    [string]$Container = "fis_ai_engine",
    [int]$TimeoutSeconds = 8
)

function Invoke-DockerWithTimeout {
    param(
        [string]$Label,
        [string[]]$DockerArgs
    )

    Write-Host "`n=== $Label ===" -ForegroundColor Cyan
    $job = Start-Job -ScriptBlock {
        param($cArgs)
        & docker @cArgs 2>&1
    } -ArgumentList (,$DockerArgs)

    $done = Wait-Job -Job $job -Timeout $TimeoutSeconds
    if ($null -eq $done) {
        Write-Host "[TIMED OUT after ${TimeoutSeconds}s] 'docker $($DockerArgs -join ' ')' stalled (container cgroup or Docker Desktop may be wedged)." -ForegroundColor Red
        Stop-Job -Job $job -ErrorAction SilentlyContinue
        Remove-Job -Job $job -Force -ErrorAction SilentlyContinue
        return $false
    }

    $output = Receive-Job -Job $job
    Remove-Job -Job $job -Force -ErrorAction SilentlyContinue
    if ($output) {
        $output | ForEach-Object { Write-Host $_ }
    } else {
        Write-Host "(no output)" -ForegroundColor DarkGray
    }
    return $true
}

Invoke-DockerWithTimeout -Label "Container Status (ps)" -DockerArgs @("ps", "-a", "--filter", "name=$Container")
Invoke-DockerWithTimeout -Label "Container State & OOM Check (inspect)" -DockerArgs @(
    "inspect", $Container,
    "--format", "Status={{.State.Status}} | Health={{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}} | OOMKilled={{.State.OOMKilled}} | ExitCode={{.State.ExitCode}} | Restarting={{.State.Restarting}}"
)
Invoke-DockerWithTimeout -Label "Last 30 Log Lines" -DockerArgs @("logs", "--tail", "30", $Container)
Invoke-DockerWithTimeout -Label "Resource Usage (stats)" -DockerArgs @("stats", "--no-stream", $Container)

$ok1 = Invoke-DockerWithTimeout -Label "Model Volume Size (Sample 1)" -DockerArgs @("exec", $Container, "du", "-sh", "/models")
if ($ok1) {
    Write-Host "`nWaiting 5s for Sample 2..." -ForegroundColor DarkGray
    Start-Sleep -Seconds 5
    Invoke-DockerWithTimeout -Label "Model Volume Size (Sample 2)" -DockerArgs @("exec", $Container, "du", "-sh", "/models")
    Invoke-DockerWithTimeout -Label "Files in /models" -DockerArgs @("exec", $Container, "ls", "-lh", "/models")
}
