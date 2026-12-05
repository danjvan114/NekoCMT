# 一键拉起开发环境（已经在跑的会跳过，不会重复起）
#   8897 主站 / 8899 管理端 / 8900 开放平台  ← node server.js 一起起
#   5173 主站前端 / 5174 开放平台前端
# 用法：在项目根目录执行  .\dev.ps1
# 停：.\dev.ps1 -Stop

param([switch]$Stop)

$root = $PSScriptRoot
$logs = Join-Path $root 'logs'
New-Item -ItemType Directory -Force $logs | Out-Null

function Test-Port($p) {
  return [bool](Test-NetConnection -ComputerName 127.0.0.1 -Port $p -InformationLevel Quiet -WarningAction SilentlyContinue)
}

if ($Stop) {
  Get-Process node -ErrorAction SilentlyContinue |
    Where-Object { $_.Path -like '*nodejs*' -or $_.Path -like '*node.exe' } |
    ForEach-Object {
      $cmd = (Get-CimInstance Win32_Process -Filter "ProcessId=$($_.Id)").CommandLine
      if ($cmd -match 'server\.js|vite') { Stop-Process -Id $_.Id -Force }
    }
  '已停止所有开发进程'
  return
}

if (-not (Test-Port 8897)) {
  $p = Start-Process node -ArgumentList 'server.js' -WorkingDirectory $root -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logs 'server.out.log') `
    -RedirectStandardError (Join-Path $logs 'server.err.log') -PassThru
  "后端已启动 PID=$($p.Id)"
} else { '后端已在运行' }

foreach ($item in @(@{ port = 5173; dir = 'vue'; log = 'vue.log'; name = '主站前端' },
                    @{ port = 5174; dir = 'openvue'; log = 'openvue.log'; name = '开放平台前端' })) {
  if (Test-Port $item.port) { "$($item.name)已在运行" ; continue }
  $dir = Join-Path $root $item.dir
  Start-Process cmd.exe -ArgumentList '/c', "npm run dev > `"$($logs)\$($item.log)`" 2>&1" `
    -WorkingDirectory $dir -WindowStyle Hidden | Out-Null
  "$($item.name)启动中（:$($item.port)）"
}

Start-Sleep -Seconds 6
''
'端口状态：'
foreach ($p in 8897, 8899, 8900, 5173, 5174) { "  $p : " + $(if (Test-Port $p) { '在线' } else { '没起来' }) }
''
'  主站          http://localhost:5173'
'  管理端        http://localhost:8899'
'  开放平台前端  http://localhost:5174'
'  开放平台接口  http://localhost:8900'
