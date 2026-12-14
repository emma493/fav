# Remove all Juicy Ads from HTML files
$htmlFiles = Get-ChildItem -Path "D:\PICS ~Pictures\fav\*.html" -Filter "*.html"

foreach ($file in $htmlFiles) {
    $content = [System.IO.File]::ReadAllText($file)
    
    # Remove all Juicy Ads references
    $content = $content -replace '\[Juicy Ads\]', ''
    $content = $content -replace 'adsbyjuicy', ''
    $content = $content -replace 'poweredby.jads.co', ''
    $content = $content -replace '11296\d+', ''
    
    # Remove empty lines left from removal (double newlines)
    $content = $content -replace "`n`n`n", "`n`n"
    
    [System.IO.File]::WriteAllText($file, $content)
    Write-Host "Processed: $($file.Name)"
}

Write-Host "Done! All Juicy Ads removed from HTML files."