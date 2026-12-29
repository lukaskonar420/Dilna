# Local x64 build. Does not install a runtime or change the machine environment.
[CmdletBinding()]
param([switch]$Offline)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$version = '1.0.4443.33'
$sha256 = 'A570CB0767DB31C525040C4F889AA32CEDBD71FF92D5FC2E0E98B85F9530D44B'
$sdk = Join-Path $root "deps\webview2-$version"
$output = Join-Path $root 'build\webview30'
$intermediate = Join-Path $output 'obj'
$package = Join-Path $sdk "Microsoft.Web.WebView2.$version.nupkg"
$dll = Join-Path $output 'WebView30.dll'
New-Item -ItemType Directory -Force -Path $sdk,$intermediate | Out-Null
if (-not (Test-Path -LiteralPath $package -PathType Leaf)) {
    if ($Offline) { throw "SDK missing: $package" }
    Invoke-WebRequest -UseBasicParsing -Uri "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile $package
}
if ((Get-FileHash -LiteralPath $package -Algorithm SHA256).Hash -ne $sha256) {
    throw "WebView2 SDK SHA-256 mismatch: $package"
}
# Extract just the verified build inputs and the two accompanying notices.
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive = [System.IO.Compression.ZipFile]::OpenRead($package)
try {
    foreach ($entryName in @('LICENSE.txt','NOTICE.txt','build/native/include/WebView2.h',
            'build/native/include/WebView2EnvironmentOptions.h','build/native/x64/WebView2LoaderStatic.lib')) {
        $entry = $archive.GetEntry($entryName)
        if ($null -eq $entry) { throw "Missing SDK component: $entryName" }
        $file = Join-Path $sdk $entryName
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $file) | Out-Null
        [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry,$file,$true)
    }
} finally {
    $archive.Dispose()
}
$programs = [Environment]::GetFolderPath('ProgramFilesX86')
$vswhere = Join-Path $programs 'Microsoft Visual Studio\Installer\vswhere.exe'
$install = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
if (-not $install) { throw 'MSVC C++ x64 tools not found.' }
$vc = Get-ChildItem -LiteralPath (Join-Path $install 'VC\Tools\MSVC') -Directory | Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
$tools = Join-Path $vc.FullName 'bin\Hostx64\x64'
$kits = Join-Path $programs 'Windows Kits\10'
$kit = Get-ChildItem -LiteralPath (Join-Path $kits 'Include') -Directory | Where-Object { $_.Name -match '^10[.]\d+[.]\d+[.]\d+$' } | Sort-Object { [version]$_.Name } -Descending | Select-Object -First 1
if (-not $kit) { throw 'Windows SDK x64 not found.' }
$lib = Join-Path $kits ('Lib\' + $kit.Name)
$inc = $kit.FullName
$argsCL = @('/nologo','/std:c++17','/W4','/utf-8','/EHsc','/permissive-','/guard:cf','/O2','/MT','/LD',
    '/DUNICODE','/D_UNICODE','/DWIN32_LEAN_AND_MEAN','/DNOMINMAX','/D_WIN32_WINNT=0x0A00',
    "/I$($vc.FullName)\include","/I$inc\shared","/I$inc\ucrt","/I$inc\um","/I$inc\winrt","/I$sdk\build\native\include",
    "/Fo$intermediate\WebView30.obj","/Fe$dll","$PSScriptRoot\webview30.cpp",
    '/link','/DYNAMICBASE','/HIGHENTROPYVA','/NXCOMPAT','/GUARD:CF','/INCREMENTAL:NO','/OPT:REF','/OPT:ICF',
    "/IMPLIB:$intermediate\WebView30.lib","/LIBPATH:$($vc.FullName)\lib\x64","/LIBPATH:$lib\ucrt\x64","/LIBPATH:$lib\um\x64",
    "$sdk\build\native\x64\WebView2LoaderStatic.lib",'user32.lib','advapi32.lib','ole32.lib','oleaut32.lib','shlwapi.lib',
    'shell32.lib','version.lib','uuid.lib')
& (Join-Path $tools 'cl.exe') @argsCL
if ($LASTEXITCODE -ne 0) { throw 'MSVC build failed.' }
$dumpbin = Join-Path $tools 'dumpbin.exe'
$exports = & $dumpbin /nologo /exports $dll
if ($LASTEXITCODE -ne 0) { throw 'Cannot read native exports.' }
foreach ($function in @('CreateDilna','ResizeDilna','PostDilna','FocusDilna','DisposeDilna','TestDilna','InputDilna','CaptureDilna')) {
    if (-not ($exports -match "\s$function\s*$")) { throw "Missing export: $function" }
}
$dependencies = & $dumpbin /nologo /dependents $dll
if ($LASTEXITCODE -ne 0 -or ($dependencies -match '(WebView2Loader|MSVCP\d+|VCRUNTIME\d+).*\.dll')) {
    throw 'The webview loader and C++ runtime must be statically linked.'
}
foreach ($name in @('LICENSE.txt','NOTICE.txt')) {
    $source = Join-Path $sdk $name
    $target = Join-Path $output "WebView2-$name"
    Copy-Item -LiteralPath $source -Destination $target -Force
    if ((Get-FileHash -LiteralPath $target).Hash -ne (Get-FileHash -LiteralPath $source).Hash) { throw "Copy failed: $name" }
}
$exports | Select-String -Pattern 'Dilna$'
Get-FileHash -LiteralPath $dll
