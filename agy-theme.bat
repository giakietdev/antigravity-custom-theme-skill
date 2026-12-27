@echo off
chcp 65001 >nul
setlocal EnableExtensions
cd /d "%~dp0"

if /i not "%AGY_LANG%"=="vi" set "AGY_LANG=en"
set "AGY_CMD="
set "AGY_EXTRA="

:parse_args
if "%~1"=="" goto :dispatch
if /i "%~1"=="--lang" goto :arg_lang
if defined AGY_CMD goto :arg_extra
if /i "%~1"=="--install" goto :arg_install
if /i "%~1"=="-NoStartup" goto :arg_nostartup
if /i "%~1"=="--build" goto :arg_build
if /i "%~1"=="--doctor" goto :arg_doctor
if /i "%~1"=="--uninstall" goto :arg_uninstall
if /i "%~1"=="--help" goto :arg_help
if /i "%~1"=="-h" goto :arg_help
if /i "%AGY_LANG%"=="vi" (
    echo [Antigravity Custom Theme] Tùy chọn không hợp lệ: %~1
) else (
    echo [Antigravity Custom Theme] Unknown option: %~1
)
goto :cli_help

:arg_lang
if /i "%~2"=="vi" (
    set "AGY_LANG=vi"
) else (
    set "AGY_LANG=en"
)
shift
shift
goto :parse_args

:arg_install
set "AGY_CMD=install"
shift
goto :parse_args

:arg_nostartup
set "AGY_CMD=install_nostartup"
set "AGY_EXTRA=%AGY_EXTRA% -NoStartup"
shift
goto :parse_args

:arg_build
set "AGY_CMD=build"
shift
goto :parse_args

:arg_doctor
set "AGY_CMD=doctor"
shift
goto :parse_args

:arg_uninstall
set "AGY_CMD=uninstall"
shift
goto :parse_args

:arg_help
set "AGY_CMD=help"
shift
goto :parse_args

:arg_extra
set "AGY_EXTRA=%AGY_EXTRA% %1"
shift
goto :parse_args

:dispatch
if "%AGY_CMD%"=="install" goto :cli_install
if "%AGY_CMD%"=="install_nostartup" goto :cli_install_nostartup
if "%AGY_CMD%"=="build" goto :cli_build
if "%AGY_CMD%"=="doctor" goto :cli_doctor
if "%AGY_CMD%"=="uninstall" goto :cli_uninstall
if "%AGY_CMD%"=="help" goto :cli_help

:menu
cls
if /i "%AGY_LANG%"=="vi" goto :menu_vi

echo ============================================================
echo   Antigravity Custom Theme v3.0 - Windows Launcher [EN]
echo ============================================================
echo.
echo   [1] Install / Repair Theme ^& Patch Shortcuts
echo   [2] Rebuild Payload (Node.js)
echo   [3] Run Doctor Health Check
echo   [4] Uninstall Theme Completely
echo   [5] Language: English -^> Tiếng Việt [L]
echo   [0] Exit
echo.
set "choice="
set /p "choice=Select an option [0-5, L]: "
goto :handle_choice

:menu_vi
echo ============================================================
echo   Antigravity Custom Theme v3.0 - Trình Khởi Chạy [VI]
echo ============================================================
echo.
echo   [1] Cài đặt / Sửa chữa Theme ^& Vá Shortcut
echo   [2] Build lại Payload (Node.js)
echo   [3] Chạy kiểm tra sức khỏe (Doctor)
echo   [4] Gỡ cài đặt Theme hoàn toàn
echo   [5] Ngôn ngữ: Tiếng Việt -^> English [L]
echo   [0] Thoát
echo.
set "choice="
set /p "choice=Chọn chức năng [0-5, L]: "

:handle_choice
if "%choice%"=="1" goto :do_install
if "%choice%"=="2" goto :do_build
if "%choice%"=="3" goto :do_doctor
if "%choice%"=="4" goto :do_uninstall
if "%choice%"=="5" goto :toggle_lang
if /i "%choice%"=="L" goto :toggle_lang
if "%choice%"=="0" goto :end
echo.
if /i "%AGY_LANG%"=="vi" goto :invalid_vi
echo Invalid selection. Please enter 0, 1, 2, 3, 4, 5, or L.
timeout /t 2 /nobreak >nul
goto :menu

:invalid_vi
echo Lựa chọn không hợp lệ. Vui lòng nhập 0, 1, 2, 3, 4, 5 hoặc L.
timeout /t 2 /nobreak >nul
goto :menu

:toggle_lang
if /i "%AGY_LANG%"=="vi" goto :set_en
set "AGY_LANG=vi"
goto :menu

:set_en
set "AGY_LANG=en"
goto :menu

:do_install
echo.
if /i "%AGY_LANG%"=="vi" (
    echo [Antigravity Custom Theme] Đang cài đặt và khởi chạy daemon...
) else (
    echo [Antigravity Custom Theme] Installing and starting daemon...
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install-win.ps1"
echo.
pause
goto :menu

:do_build
echo.
if /i "%AGY_LANG%"=="vi" (
    echo [Antigravity Custom Theme] Đang build dist\theme_payload.js ^& dist\studio_payload.js bằng Node.js...
) else (
    echo [Antigravity Custom Theme] Building dist\theme_payload.js ^& dist\studio_payload.js via Node.js...
)
node "%~dp0scripts\build_payload.mjs"
echo.
pause
goto :menu

:do_doctor
echo.
node "%~dp0scripts\doctor.js" --lang %AGY_LANG%
echo.
pause
goto :menu

:do_uninstall
echo.
if /i "%AGY_LANG%"=="vi" (
    echo [Antigravity Custom Theme] Đang gỡ cài đặt theme và dừng daemon...
) else (
    echo [Antigravity Custom Theme] Uninstalling theme and stopping daemon...
)
node "%~dp0scripts\uninstall.js"
echo.
pause
goto :menu

:cli_install
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install-win.ps1"%AGY_EXTRA%
exit /b %ERRORLEVEL%

:cli_install_nostartup
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\install-win.ps1"%AGY_EXTRA%
exit /b %ERRORLEVEL%

:cli_build
node "%~dp0scripts\build_payload.mjs"%AGY_EXTRA%
exit /b %ERRORLEVEL%

:cli_doctor
node "%~dp0scripts\doctor.js" --lang %AGY_LANG%%AGY_EXTRA%
exit /b %ERRORLEVEL%

:cli_uninstall
node "%~dp0scripts\uninstall.js"%AGY_EXTRA%
exit /b %ERRORLEVEL%

:cli_help
if /i "%AGY_LANG%"=="vi" goto :cli_help_vi
echo Usage: agy-theme.bat [--install ^| -NoStartup ^| --build ^| --doctor ^| --uninstall] [--lang en^|vi]
echo Run without arguments to open the interactive menu.
exit /b 0

:cli_help_vi
echo Cách dùng: agy-theme.bat [--install ^| -NoStartup ^| --build ^| --doctor ^| --uninstall] [--lang en^|vi]
echo Chạy không kèm tham số để mở menu tương tác.
exit /b 0

:end
endlocal
exit /b 0
