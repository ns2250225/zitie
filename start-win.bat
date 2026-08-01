@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

title CalliSheet 字帖工坊 - 一键启动

REM 切换到脚本所在目录，确保在任何位置双击都能正确定位项目
cd /d "%~dp0"

echo ============================================
echo   CalliSheet 字帖工坊 - 一键启动
echo ============================================
echo.

REM 1. 检测 Node.js 是否安装
echo [1/3] 检测 Node.js...
where node >nul 2>&1
if errorlevel 1 (
    echo.
    echo [错误] 未检测到 Node.js。
    echo.
    echo 请前往 https://nodejs.org 下载并安装 Node.js 18 或更高版本^（推荐 LTS 版^）。
    echo 安装完成后重新双击本脚本即可。
    echo.
    pause
    exit /b 1
)

REM 解析 Node 主版本号
for /f "delims=v tokens=*" %%i in ('node -v') do set "NODE_VERSION=%%i"
for /f "tokens=1 delims=." %%i in ("!NODE_VERSION!") do set "NODE_MAJOR=%%i"

if !NODE_MAJOR! LSS 18 (
    echo.
    echo [错误] Node.js 版本过低：v!NODE_VERSION!
    echo 本项目需要 Node.js 18 或更高版本。
    echo 请前往 https://nodejs.org 下载新版并安装。
    echo.
    pause
    exit /b 1
)
echo       已安装 Node.js v!NODE_VERSION!  OK
echo.

REM 2. 检测依赖，缺失时自动安装
echo [2/3] 检测项目依赖...
if not exist "node_modules" (
    echo       未找到 node_modules，开始安装依赖...
    echo       使用国内镜像源，首次安装约需 1-3 分钟，请耐心等待。
    echo.
    call npm install --registry=https://registry.npmmirror.com --no-audit --no-fund
    if errorlevel 1 (
        echo.
        echo [错误] 依赖安装失败。请检查网络连接后重新运行本脚本。
        echo.
        pause
        exit /b 1
    )
    echo.
    echo       依赖安装完成。
) else (
    echo       node_modules 已存在，跳过安装。
)
echo.

REM 3. 启动 Vite 开发服务器并自动打开浏览器
echo [3/3] 启动开发服务器...
echo       浏览器将自动打开 http://localhost:5173
echo       按 Ctrl+C 可停止服务。
echo.

call npx vite --open --port 5173 --strictPort

REM vite 被 Ctrl+C 终止时退出码不可靠，仅对快速退出的异常情况给出提示
if errorlevel 1 (
    echo.
    echo [提示] 开发服务器已停止。
    echo       若为端口 5173 被占用导致启动失败，请关闭占用该端口的程序后重试。
    echo.
    pause
)

endlocal
