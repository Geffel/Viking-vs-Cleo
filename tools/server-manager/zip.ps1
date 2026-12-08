param(
    [Parameter(Mandatory=$true)][ValidateSet('Expand', 'AddManifest')][string]$Mode,
    [Parameter(Mandatory=$true)][string]$Archive,
    [Parameter(Mandatory=$true)][string]$Destination
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
if ($Mode -eq 'AddManifest') {
    $zip = [IO.Compression.ZipFile]::Open($Archive, 'Update')
    try {
        if ($null -ne $zip.GetEntry('release.json')) { throw 'release.json already exists in archive.' }
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $Destination, 'release.json', 'Optimal') | Out-Null
    } finally { $zip.Dispose() }
    exit 0
}

# Only expand into a new staging directory. Validate the entire central
# directory before writing any entry. Never use Expand-Archive on unchecked ZIPs.
if (Test-Path -LiteralPath $Destination) { throw 'Extraction destination must not exist.' }
$targetRoot = [IO.Path]::GetFullPath($Destination).TrimEnd('\', '/') + [IO.Path]::DirectorySeparatorChar
$zip = [IO.Compression.ZipFile]::OpenRead($Archive)
try {
    if ($zip.Entries.Count -gt 100000) { throw 'Too many ZIP entries.' }
    $seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    $paths = [Collections.Generic.Dictionary[string,string]]::new([StringComparer]::OrdinalIgnoreCase)
    $files = [Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
    [long]$total = 0
    foreach ($entry in $zip.Entries) {
        $directory = $entry.FullName.EndsWith('/')
        $name = $entry.FullName.TrimEnd('/')
        if (!$name -or $name.Contains('\')) { throw 'Unsafe ZIP path.' }
        foreach ($part in $name.Split('/')) {
            if (!$part -or $part -eq '.' -or $part -eq '..' -or $part -match '[<>:"|?*\x00-\x1f]' -or
                $part -match '[. ]$' -or $part -match '^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)') { throw "Unsafe ZIP path: $name" }
        }
        $target = [IO.Path]::GetFullPath([IO.Path]::Combine($targetRoot, $name))
        if (!$target.StartsWith($targetRoot, [StringComparison]::OrdinalIgnoreCase)) { throw 'ZIP path leaves staging directory.' }
        $kind = ($entry.ExternalAttributes -shr 16) -band 0xF000
        if ($kind -notin @(0, 0x8000, 0x4000) -or (($entry.ExternalAttributes -band 0x400) -ne 0) -or
            ($kind -eq 0x4000 -and !$directory) -or ($kind -eq 0x8000 -and $directory)) { throw "ZIP link or unsupported type: $name" }
        if (!$seen.Add($name)) { throw "Duplicate ZIP path: $name" }
        $prefix = ''
        foreach ($part in $name.Split('/')) {
            $prefix = if ($prefix) { "$prefix/$part" } else { $part }
            if ($paths.ContainsKey($prefix) -and $paths[$prefix] -cne $prefix) { throw "ZIP case collision: $name" }
            $paths[$prefix] = $prefix
        }
        if (!$directory) { $files.Add($name) | Out-Null }
        $total += $entry.Length
        if ($total -gt 4294967296) { throw 'ZIP expands beyond 4 GiB.' }
    }
    foreach ($name in $paths.Keys) {
        $slash = $name.LastIndexOf('/')
        if ($slash -ge 0 -and $files.Contains($name.Substring(0, $slash))) { throw "ZIP file/directory collision: $name" }
    }
    [IO.Directory]::CreateDirectory($targetRoot) | Out-Null
    foreach ($entry in $zip.Entries) {
        if ($entry.FullName.EndsWith('/')) { continue }
        $target = [IO.Path]::GetFullPath([IO.Path]::Combine($targetRoot, $entry.FullName))
        [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($target)) | Out-Null
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $target, $false)
    }
} finally { $zip.Dispose() }
