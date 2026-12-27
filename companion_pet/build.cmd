@echo off
setlocal
cd /d "%~dp0"

set "FX=%WINDIR%\Microsoft.NET\Framework64\v4.0.30319"
set "CSC=%FX%\csc.exe"

if not exist "%CSC%" (
  echo [ERROR] .NET Framework 4.x compiler not found: %CSC%
  echo Please install .NET Framework 4.x ^(Windows 10/11 normally includes it^).
  exit /b 1
)

"%CSC%" /nologo /target:winexe /out:AigoPet.exe ^
  /r:"%FX%\System.dll" ^
  /r:"%FX%\System.Core.dll" ^
  /r:"%FX%\System.Web.Extensions.dll" ^
  /r:"%FX%\Microsoft.VisualBasic.dll" ^
  /r:"%FX%\System.Xaml.dll" ^
  /r:"%FX%\WPF\PresentationCore.dll" ^
  /r:"%FX%\WPF\PresentationFramework.dll" ^
  /r:"%FX%\WPF\WindowsBase.dll" ^
  AigoPet.cs

if errorlevel 1 (
  echo [ERROR] Build failed.
  exit /b 1
)

echo [OK] Built AigoPet.exe
endlocal
