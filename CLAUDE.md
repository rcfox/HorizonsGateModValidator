# Horizon's Gate Mod Validator - Project Context

## Overview
A validator for Horizon's Gate game mod files. Validates mod syntax, object types, property types, and provides typo suggestions. Available as both a web UI and command-line tool.

## Usage

### Web UI
Open `public/index.html` in a browser to use the interactive validator with clickable corrections and auto-fix suggestions.

### Command-Line Interface
The CLI tool provides linter-style validation for mod files with support for batch processing.

**Build the CLI:**
```bash
npm run build:cli
```

**Basic usage:**
```bash
./dist/src/cli.js <paths...> [options]
```

**Options:**
- `-r, --recursive` - Recursively process directories (default: false)
- `-f, --format <type>` - Output format: `gcc` (default) or `json`
- `-e, --error-level <level>` - Minimum severity to display: `error`, `warning`, or `info` (default: `info`)
- `-V, --version` - Show version number
- `-h, --help` - Show help

**Examples:**
```bash
# Validate a single file
./dist/src/cli.js mods/mymod.txt

# Validate multiple files
./dist/src/cli.js mod1.txt mod2.txt

# Validate all .txt files in a directory
./dist/src/cli.js mods/

# Recursively validate all .txt files
./dist/src/cli.js mods/ -r

# Show only errors (hide warnings and info)
./dist/src/cli.js mods/ -e error

# Output as JSON for tooling integration
./dist/src/cli.js mods/ -f json

# Use shell globs (expanded by shell before CLI sees them)
./dist/src/cli.js mods/**/*.txt
```

**File discovery:**
- Explicitly specified files: Any extension is validated
- Directories: Only `.txt` files are processed by default
- Non-recursive by default (use `-r` to recurse)

**Exit codes:**
- `0` - Success (no messages printed at current error level)
- `1` - Failure (messages printed or file errors encountered)

**Output formats:**

*GCC-style (default):*
```
file.txt:55: error: Property '...' does not end with semicolon
file.txt:71: warning: Numeric enum value used for itemCategory
```

*JSON:*
```json
{
  "summary": {
    "filesProcessed": 1,
    "filesWithErrors": 1,
    "totalErrors": 2,
    "totalWarnings": 2,
    "totalInfo": 0
  },
  "files": [
    {
      "file": "example.txt",
      "valid": false,
      "messages": [ ... ]
    }
  ]
}
```

## Project Structure

### Source Files (`/src`)
- **cli.ts** - Command-line interface (compiles to `dist/src/cli.js`)
- **validator.ts** - Main validation orchestrator
- **parser.ts** - Parses mod file format into structured objects
- **lexer.ts** - Tokenizes mod file content
- **property-validator.ts** - Validates property values against expected types
- **formula-parser.ts** - Parses formula strings into ASTs
- **formula-ast-validator.ts** - Validates formula ASTs
- **formula-validator.ts** - High-level formula validation coordinator
- **task-validator.ts** - Validates task strings and parameters
- **value-validators.ts** - Validators for primitive types (boolean, integer, float, etc.)
- **string-similarity.ts** - Levenshtein distance for typo suggestions (MAX_EDIT_DISTANCE = 3)
- **types.ts** - TypeScript type definitions
- **formula-metadata.ts** - Metadata loading for formula operators/functions
- **dynamic-text-parser.ts** - Parses `<tag=arg=...>` dynamic text in string values into segments
- **dynamic-text-validator.ts** - Validates dynamic text tags against `dynamic-text.json`
- **declaration-scanner.ts** - Finds `-- #validator declare <name> = <value>` directives in mod files
- **error-codes.ts** - Validation error codes and the context each one requires
- **position-utils.ts** - Shared position calculation helpers
- **index.ts** - Library entry point, bundled into `public/validator.bundle.js`
- **mod-schema.json** - Generated schema with class definitions, type aliases, and enums
- **mod-schema.d.ts** - TypeScript definitions for schema
- **formula.json** - Formula operator and function metadata
- **dynamic-text.json** - Dynamic text syntax metadata
- **tasks.json** - Task reference metadata
- **globalTriggers.json** - Global trigger reference metadata
- **globalvars.json** - Global variable reference metadata

### Source Files (`/src/pages`)
Browser application code (compiled to `public/app.bundle.js`):
- **index.ts** - Entry point for app bundle, initializes all pages
- **validator-page.ts** - Main validator UI (index.html) - file tree, editor, validation results, corrections
- **formulas-page.ts** - Formula reference page (formulas.html)
- **tasks-page.ts** - Task reference page (tasks.html)
- **dynamic-text-page.ts** - Dynamic text reference page (dynamic-text.html)
- **globalvars-page.ts** - Global variable reference page (globalvars.html)
- **globaltriggers-page.ts** - Global trigger reference page (globaltriggers.html)
- **shared-utils.ts** - Shared utilities for all pages (theme, HTML escaping, DOM helpers)

### Source Files (`/src/tools`)
- **formula-visualizer.ts** - CLI tool to visualize formula ASTs (for debugging)

### Tests (`/test`)
- **test-utils.ts** - Contains several helper functions for writing tests
- Several test files, named by functionality

### Web UI (`/public`)
- **index.html** - Main validator page
- **formulas.html** - Formula reference page
- **tasks.html** - Task reference page
- **dynamic-text.html** - Dynamic text reference page
- **globalvars.html** - Global variable reference page
- **globaltriggers.html** - Global trigger reference page
- **shared-base.css** - Base styles shared across all pages
- **shared-reference.css** - Styles for reference pages (formulas, tasks, dynamic-text)
- **validator.css** - Validator page specific styles
- **formulas.css** - Formula reference page specific styles
- **tasks.css** - Task reference page specific styles
- **dynamic-text.css** - Dynamic text reference page specific styles
- **globalvars.css** - Global variable reference page specific styles
- **globaltriggers.css** - Global trigger reference page specific styles
- **app.bundle.js** - Browser app bundle (gitignored, generated at build time from `src/pages/index.ts`)
- **validator.bundle.js** - Validator logic bundle (gitignored, generated at build time from `src/index.ts`)
- **\*.bundle.js.map** - Source maps for bundles (gitignored)

### Build Tools
- **extract_schema.cjs** - Extracts schema from C# source code in `/home/rcfox/code/hg/Tactics/`
- **build-bundle.js** - Creates browser bundles using esbuild (validator.bundle.js and app.bundle.js)
- **build-data.cjs** - Builds the reference data under `/src` from an extraction run's JSONL, unifying every job on `{ gameVersion, <collection>[] }`: `tasks`, `operators`, `tags`, `globalTriggers`, `globalVars`. Reads `src/<name>.jsonl` when present, otherwise normalises the existing `src/<name>.json` in place, so a partial re-extraction still leaves every file in the same shape. Bump `GAME_VERSION` at the top of the script when the decompiled source moves to a new build.
  - `npm run build:data` - every job
  - `node build-data.cjs tasks formula` - named jobs only
  - `node build-data.cjs --check` - report what would change, write nothing
  - Fields merged in after extraction (`officialDescription`, `consoleCommand` on tasks) come from a generated sidecar - `src/task-descriptions.json`, built by `extract-task-descriptions.cjs` - and from nowhere else, so a stale value cannot outlive the thing it described. A missing sidecar is an error rather than a silent omission. Review-only fields (`sourceLine` on global triggers) are dropped.
- **extract-task-descriptions.cjs** - Extracts the game's own task documentation from `taskDescriptions.Add(...)` and `consoleCommandDescriptions.Add(...)` in `Tactics/Data.cs` into `src/task-descriptions.json`, which `build-data.cjs` merges onto the tasks as `officialDescription` and `consoleCommand`. Keys are resolved through task aliases, so a description written against an alias lands on the canonical entry.
  - A task documented in **both** tables with different text is a hard error - the task form and the console form describe different behaviour, and choosing silently would hide one. Pass `--prefer=task` or `--prefer=console` to resolve, or reconcile the source. Identical text in both tables is treated as a duplicate.
  - As of 1.6.06 three tasks conflict (`revive`, `heal`, `clearactors`); the file is currently generated with `--prefer=task`, matching what the earlier hand-merge used.
  - `--check` reports without writing.
- **check-evidence.cjs** - Verifies each extraction job's `src/*.jsonl` against its citation sidecar `out/*.evidence.jsonl`: every cited line must exist and contain its snippet verbatim; every claim the job's schema requires must have a supporting record; no record may support a claim that does not exist; and every input `type` must be a known primitive, named resource, job-specific type, or class/enum from `mod-schema.json`. Jobs with no data file are skipped. Run after an extraction run.
  - `node check-evidence.cjs` - every job that has output
  - `node check-evidence.cjs tasks formula` - named jobs only
  - `node check-evidence.cjs --complete` - also run the end-of-run checks (globalvars worklist coverage, `related` cross-links), which only hold once a run has finished
  - `node check-evidence.cjs --vocabulary` - print the vocabularies the run derived, to see what a schema re-extraction changed
  - The globalvars completeness check treats a worklist name as accounted for if it is mentioned in `out/errors.md` or in any `out/review/*.md`, so triaging notes out of the intake log does not break it.
  - Trigger flags, trigger effect fields, element values and ID spaces are derived from `mod-schema.json`, and the formula context vocabulary from `Formula.calculate`'s signature, so they follow a game version update. The primitive/resource type names and the globalvars shape, lifetime and category taxonomies are fixed in the script and mirror tables in `prompts/` - edit both together.

## Key Features

### Validation
- **Object type validation** - Checks against known types and aliases
- **Property validation** - Validates property names and types
- **Type-specific validation**:
  - Primitives: boolean, integer, float, byte, string
  - Vectors: Vector2, Vector3, Rectangle, TileCoord
  - Formulas: Complex validation with function/operator checking
  - Enums: Automatic validation for every enum in `mod-schema.json`
  - Lists: Validates list contents based on element type
- **Multi-line formula support** - Handles formulas split across lines
- **Semicolon validation** - Ensures proper semicolon placement
- **Boarding zone validation** - `[Zone]` objects with a `bz_` ID need `travelPoint_0`-`9` and `0B`-`9B` (error, boarding can crash without them) and `0C`/`1C` (warning, used by the main menu)

### Typo Correction
- Uses Levenshtein distance (max 3 edits) to suggest corrections
- Clickable correction links in the UI
- Auto-correction is undoable with Ctrl+Z (uses `document.execCommand`)
- Works for:
  - Object type names
  - Property names
  - Enum values
  - Handles multi-property lines (e.g., `ID=foo; sprite=232; itemCategory=armdgfor;`)

### Schema Extraction
- **Automatic extraction from C# source code**
- Handles:
  - Public fields and properties (including getters/setters)
  - Pattern fields (e.g., `bodyPartN` matches `bodyPart1`, `bodyPart2`, etc.)
  - Virtual properties from DataManager dictionary access
  - Consecutive case statements (fall-through cases)
  - Type aliases (58 aliases including `AvAffecterAoE` and `AvAffecterAOE`)
  - Dynamic categorization (definition/instance/nested)
- **Important regex**: `/new\s+(\w+)\(\s*valuesDict\s*[,)]/` - Only matches when `valuesDict` is first argument (not nested like `valuesDict["key"]`)
- Filters out:
  - Static properties
  - Duplicate virtual properties (real fields take precedence)

## Important Implementation Details

### Multi-line Values
Parser collects value tokens across newlines until it reaches a semicolon, a comment on the same line, a `[`, or the next `IDENTIFIER=` (new property). A `key=value;` directly after the `=` is kept as a dictionary-style value.

### Position Tracking
The parser tracks precise positions for all elements to enable accurate corrections:

**PropertyInfo** contains:
- `value: string` - The property value, without surrounding whitespace (use this for comparisons)
- `rawValue: string` - The property value including surrounding whitespace
- `nameStartLine`, `nameStartColumn`, `nameEndColumn` - Position of the property name
- `valueStartLine`, `valueStartColumn`, `valueEndLine`, `valueEndColumn` - Position of the property value (the trimmed `value`, not `rawValue`)
  - Values can span multiple lines (e.g., formulas)
  - Columns are 0-indexed, lines are 1-indexed
  - endColumn is exclusive (like JavaScript slice)

**ParsedObject** contains:
- `typeStartLine`, `typeStartColumn`, `typeEndColumn` - Position of the object type name (text between `[` and `]`)
- `typeBracketEndColumn` - Position immediately after the closing `]` bracket (useful for inserting properties after the object type declaration)

This position tracking enables exact text replacement without any text searching or pattern matching.

### Type Aliases
Mod code allows for object type aliases where a new name is used for an actual class name.
Some common examples are:
- `AvAffecter` → `ActorValueAffecter`
- `AvAffecterAoE` / `AvAffecterAOE` → `AreaOfEffect`
- `ActionAOE` → `AreaOfEffect`
But there are many more.

### Enum Validation
Some enum names exist in more than one class (e.g., `specialProperty` in both Action and ItemType). `mod-schema.json` keys these as `Class.enumName`, and `PropertyValidator.resolveEnumName()` tries the namespaced key before the bare name.

All enums are automatically validated - no hardcoded enum names required.

### Correction Logic
The correction system uses position-based text replacement for accuracy and simplicity:

**Correction Interface**:
```typescript
interface Correction {
  filePath: string;       // file the correction applies to
  startLine: number;      // 1-indexed (line number)
  startColumn: number;    // 0-indexed (character position in line)
  endLine: number;        // 1-indexed (>= startLine for multi-line)
  endColumn: number;      // 0-indexed (exclusive, like slice)
  replacementText: string;
  displayText?: string;   // optional link text (e.g., "filename:line")
}
```

**How it works**:
1. Validators create corrections with exact positions from the parser's position tracking
2. UI receives correction objects with precise start/end coordinates
3. `applyCorrection()` converts line/column to absolute character position
4. Text is replaced using `document.execCommand('insertText')` for undo support
5. No text searching, pattern matching, or similarity checking in the UI

**Key benefits**:
- Exact, reliable text replacement
- Supports multi-line values (formulas)
- Simple UI logic
- No ambiguity with duplicate property names

## Build & Deployment

### Commands
- `npm run build` - Compile TypeScript to `/dist`
- `npm run build:cli` - Build CLI tool (same as `build`, but semantic)
- `npm run build:bundle` - Build + create browser bundle
- `node extract_schema.cjs` - Re-extract schema from C# source
- `npm run check:evidence` - Verify extraction citations for every job with output (see check-evidence.cjs)

## Development Notes

### Line Endings
All source files in this project must use Unix line endings (`\n`)

### C# Source Location
Schema extraction expects decompiled C# files in the parent directory of the root of this project.

### Common Pitfalls
1. Consecutive case statements in DataManager.cs require special handling
2. Real fields always take precedence over virtual properties

## Sample Mod Format
```
[Action] ID=greatswordAttack;
	applyWeaponBuffs=true;
	casterAnimation=broadswing;

[AvAffecter]
	ID=greatswordAttack;
	actorValue=HP;
	magnitude=d:gswordDmg;
	element=melee;
	element=physical;
```

## Useful Tools

### Formula AST visualizer
Displays the AST for a formula, useful for debugging.

**Usage**: ./dist/src/tools/formula-visualizer.js 1+2

**Result**:

```
{
  "type": "binaryOp",
  "operator": "+",
  "left": {
    "type": "literal",
    "value": 1,
    "startLine": 0,
    "startColumn": 0,
    "endLine": 0,
    "endColumn": 1
  },
  "right": {
    "type": "literal",
    "value": 2,
    "startLine": 0,
    "startColumn": 2,
    "endLine": 0,
    "endColumn": 3
  },
  "startLine": 0,
  "startColumn": 0,
  "endLine": 0,
  "endColumn": 3
}
```

**Usage**: ./dist/src/tools/formula-visualizer.js --format dot 1+2

**Result**: 

```
digraph AST {
  node [shape=box];
  n0 [label="binaryOp\n+"];
  n1 [label="literal\n1"];
  n2 [label="literal\n2"];
  n0 -> n1 [label="left"];
  n0 -> n2 [label="right"];
}
```
