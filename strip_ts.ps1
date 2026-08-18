# Script to strip common TypeScript annotations from JSX files
param([string]$file)

$content = Get-Content $file -Raw

# Remove TypeScript type annotations (comprehensive patterns)
$patterns = @(
    # Interface declarations
    @{ Pattern = 'interface \w+\s*\{[^}]*\}\s*'; Replace = '' },
    # React.FC with generic
    @{ Pattern = ': React\.FC<\w+>'; Replace = '' },
    # React.FC without generic
    @{ Pattern = ': React\.FC'; Replace = '' },
    # useState with generic types
    @{ Pattern = 'useState<[^>]+>'; Replace = 'useState' },
    # useRef with generic types
    @{ Pattern = 'useRef<[^>]+>'; Replace = 'useRef' },
    # useContext with generic types
    @{ Pattern = 'createContext<[^>]+>'; Replace = 'createContext' },
    # Set with generic
    @{ Pattern = 'new Set<\w+>'; Replace = 'new Set' },
    # Promise with generic
    @{ Pattern = 'Promise<\w+>'; Replace = 'Promise' },
    # React.FormEvent parameter type
    @{ Pattern = '\(e: React\.FormEvent\)'; Replace = '(e)' },
    # General typed parameters like (e: any)
    @{ Pattern = '\(e: any\)'; Replace = '(e)' },
    # General typed parameters like (err: any)
    @{ Pattern = '\(err: any\)'; Replace = '(err)' },
    # Variable type annotation like : any = 
    @{ Pattern = ': any = '; Replace = ' = ' },
    # Variable type annotation arrays like : any[] = 
    @{ Pattern = ': any\[\] = '; Replace = ' = ' },
    # Return type : string
    @{ Pattern = '\): string =>'; Replace = ') =>' },
    # Return type : boolean
    @{ Pattern = '\): boolean =>'; Replace = ') =>' },
    # Return type : void
    @{ Pattern = '\): void'; Replace = ')' },
    # Parameter type string
    @{ Pattern = '\((\w+): string\)'; Replace = '($1)' },
    # Parameter type number
    @{ Pattern = '\((\w+): number\)'; Replace = '($1)' },
    # Record types
    @{ Pattern = 'Record<[^>]+>'; Replace = '' },
    # type export
    @{ Pattern = "^export type .+;\r?\n"; Replace = '' },
    # as any
    @{ Pattern = ' as any'; Replace = '' },
    # as HTMLScriptElement
    @{ Pattern = ' as HTMLScriptElement'; Replace = '' },
    # import type
    @{ Pattern = "import type \{[^}]+\} from '[^']+';?\r?\n"; Replace = '' }
)

foreach ($p in $patterns) {
    $content = [System.Text.RegularExpressions.Regex]::Replace($content, $p.Pattern, $p.Replace, [System.Text.RegularExpressions.RegexOptions]::Multiline)
}

Set-Content $file $content -NoNewline
Write-Host "Processed: $file"
