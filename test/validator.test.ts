/**
 * End-to-End Validator Tests
 * Integration tests for full mod file validation
 */

import { describe, test, expect } from 'vitest';
import { ModValidator } from '../src/validator.js';
import { expectValid, expectMessage, expectToBeDefined } from './test-utils.js';

describe('Mod Validator Integration', () => {
  describe('ID characters', () => {
    test.each(['my item', 'my-item', 'adjacent+1Arc', 'café'])('warns on ID %s', id => {
      const result = new ModValidator().validate(`[ItemType]\n\tID=${id};`, 'test.txt');
      expectMessage(result, { text: `ID '${id}' contains characters`, severity: 'warning' });
      expect(result.warnings[0]?.line).toBe(2);
    });

    test.each(['my_Item2', ' padded '])('accepts ID "%s"', id => {
      expectValid(new ModValidator().validate(`[ItemType] ID=${id};`, 'test.txt'));
    });
  });

  describe('Valid mod files', () => {
    test('validates simple action with no errors', () => {
      const modContent = `[Action] ID=testAction;
\tapplyWeaponBuffs=true;
\tcasterAnimation=broadswing;
[ActionAoE] ID=testAction;
[AvAffecter] ID=testAction;
[AvAffecterAoE] ID=testAction;
`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectValid(result);
    });

    test('validates action with nested objects', () => {
      const modContent = `[Action] ID=greatswordAttack;
\tapplyWeaponBuffs=true;

[ActionAoE] ID=greatswordAttack;
\tminRange=1;

[AvAffecter] ID=greatswordAttack;
\tactorValue=HP;
\tmagnitude=d:gswordDmg;

[AvAffecterAoE] ID=greatswordAttack;
\tminRange=0;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectValid(result);
    });

    test('validates formula properties', () => {
      const modContent = `[FormulaGlobal] ID=testFormula;
\tformula=c:STR*2+5;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectValid(result);
    });

    test('validates FormulaGlobal with x parameter in formula', () => {
      const modContent = `[FormulaGlobal] ID=customDamage;
\tformula=d:fireDmg(x)+10;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectValid(result);
    });

    test('emits info (not error) when formula contains @G runtime global-var substitution', () => {
      const modContent = `[FormulaGlobal] ID=usesGlobalVar;
\tformula=@Gmyvar+5;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expect(result.errors).toHaveLength(0);
      expectMessage(result, {
        text: 'Formula contains @G runtime global-var substitution; cannot fully validate',
        severity: 'info',
      });
    });

    test('--#validator declare resolves @G; no info or error when fully substituted', () => {
      const modContent = `-- #validator declare myvar = max:3
[FormulaGlobal] ID=usesGlobalVar;
\tformula=@Gmyvar:c:HP;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectValid(result);
    });

    test('--#validator declare value runs to next -- on same line (trailing comment ignored)', () => {
      const modContent = `-- #validator declare myvar = max:3 -- trailing human comment
[FormulaGlobal] ID=usesGlobalVar;
\tformula=@Gmyvar:c:HP;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectValid(result);
    });

    test('declared substitution surfaces wrong-arg-count errors in the substituted formula', () => {
      // bad expands to "abs:" → final formula "abs:" with no body. abs requires one
      // formula argument, so the validator should emit a wrong-arg-count error.
      const modContent = `-- #validator declare bad = abs:
[FormulaGlobal] ID=usesGlobalVar;
\tformula=@Gbad;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectMessage(result, {
        text: "Operator 'abs' does not have a use case with 0 argument(s)",
        severity: 'error',
      });
    });

    test('declarations later in source apply to earlier formula (file-scoped)', () => {
      const modContent = `[FormulaGlobal] ID=usesGlobalVar;
\tformula=@Gmyvar:c:HP;
-- #validator declare myvar = max:3`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectValid(result);
    });

    test('duplicate declarations: last one wins, earlier ones get shadow warnings', () => {
      const modContent = `-- #validator declare myvar = max:3
-- #validator declare myvar = min:7
[FormulaGlobal] ID=usesGlobalVar;
\tformula=@Gmyvar:c:HP;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      // Formula uses the winning value (line 2's min:7), so no errors
      expect(result.errors).toHaveLength(0);
      expectMessage(result, {
        text: "Declaration of 'myvar' is shadowed by a later declaration on line 2",
        severity: 'warning',
      });
      // Shadow warning is anchored at the shadowed (earlier) line
      const shadowWarning = result.warnings.find(w =>
        w.message.includes("Declaration of 'myvar'")
      );
      expect(shadowWarning?.line).toBe(1);
    });

    test('three duplicate declarations: both earlier ones get warnings pointing at the last', () => {
      const modContent = `-- #validator declare v = max:3
-- #validator declare v = max:5
-- #validator declare v = max:7
[FormulaGlobal] ID=u;
\tformula=@Gv:c:HP;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      const shadowWarnings = result.warnings.filter(w =>
        w.message.includes("Declaration of 'v'")
      );
      expect(shadowWarnings.map(w => w.line).sort()).toEqual([1, 2]);
      expect(shadowWarnings.every(w => w.message.includes('on line 3'))).toBe(true);
    });

    test('cyclic declarations: substitution hits recursion limit and errors', () => {
      const modContent = `-- #validator declare a = @GcritChance
-- #validator declare critChance = @Ga
[FormulaGlobal] ID=usesGlobalVar;
\tformula=@GcritChance+5;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectMessage(result, {
        text: '@G substitution recursion limit was reached while expanding formula',
        severity: 'error',
      });
      // Recursion error short-circuits — no unresolved-@G info should also fire
      expect(result.info.filter(m => m.message.includes('cannot fully validate'))).toHaveLength(0);
    });

    test('declaration nested inside an earlier -- comment is ignored', () => {
      const modContent = `-- some unrelated comment -- #validator declare myvar = max:3
[FormulaGlobal] ID=usesGlobalVar;
\tformula=@Gmyvar+5;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      // Declaration ignored, so @G is unresolved → info message fires
      expectMessage(result, {
        text: 'Formula contains @G runtime global-var substitution; cannot fully validate',
        severity: 'info',
      });
    });

    test('validates enum properties', () => {
      const modContent = `[ItemType] ID=testItem;
\titemCategory=weapon;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectValid(result);
    });
  });

  describe('Invalid mod files', () => {
    test('detects unknown object type', () => {
      const modContent = '[InvalidType] ID=test;';

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectMessage(result, { text: 'Unknown object type', severity: 'error' });
    });

    test('detects unknown property name', () => {
      const modContent = `[Action] ID=test;
\tinvalidProperty=value;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectMessage(result, { text: 'Unknown property', severity: 'hint' });
    });

    test('detects invalid boolean value', () => {
      const modContent = `[Action] ID=test;
\tapplyWeaponBuffs=yes;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectMessage(result, { text: 'boolean', severity: 'error' });
    });

    test('detects invalid formula syntax', () => {
      const modContent = `[FormulaGlobal] ID=test;
\tformula=between:10:c:STR;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectMessage(result, { text: 'argument', severity: 'error' });
    });

    test('detects x parameter outside FormulaGlobal context', () => {
      const modContent = `[AvAffecter] ID=testAffecter;
\tactorValue=HP;
\tmagnitude=d:fireDmg(x);`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectMessage(result, { text: "operator 'd' expects float, but got 'x'", severity: 'error' });
    });

    test('detects missing required ID property', () => {
      const modContent = '[Action] applyWeaponBuffs=true;';

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectMessage(result, { text: 'ID', severity: 'error' });
    });
  });

  describe('Typo suggestions', () => {
    test('suggests corrections for misspelled object types', () => {
      const modContent = '[Acton] ID=test;'; // Missing 'i' in Action

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectMessage(result, { text: 'Unknown object type', severity: 'error' });
      const error = result.errors.find(e => e.message.includes('Unknown object type'));
      expectToBeDefined(error?.corrections);
      expect(error.corrections.length).toBeGreaterThan(0);

      const correction = error.corrections[0]!;
      expect(correction.replacementText).toBe('Actor');
      expect(correction.startLine).toBe(1);
      expect(correction.startColumn).toBe(1);
      expect(correction.endLine).toBe(1);
      expect(correction.endColumn).toBe(6);
    });

    test('suggests corrections for misspelled property names', () => {
      const modContent = `[Action] ID=test;
\tapplyWeponBuffs=true;`; // Missing 'a' in Weapon

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectMessage(result, { text: 'Unknown property', severity: 'hint' });
      const hint = result.hints.find(h => h.message.includes('Unknown property'));
      expectToBeDefined(hint?.corrections);
      expect(hint.corrections.length).toBeGreaterThan(0);

      const correction = hint.corrections[0]!;
      expect(correction.replacementText).toBe('applyWeaponBuffs');
      expect(correction.startLine).toBe(2);
      expect(correction.startColumn).toBe(1);
      expect(correction.endLine).toBe(2);
      expect(correction.endColumn).toBe(16);
    });
  });

  describe('Action structure validation', () => {
    test('validates correct action structure', () => {
      const modContent = `[Action] ID=test;
[ActionAoE] ID=test;
[AvAffecter] ID=test;
[AvAffecterAoE] ID=test;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectValid(result);
    });

    test('ignores whitespace around IDs in action structure', () => {
      const modContent = `[Action] ID= greatswordAttack ;
[ActionAoE] ID=greatswordAttack;
[AvAffecter] ID=\tgreatswordAttack;
[AvAffecterAoE] ID=greatswordAttack  ;`;

      const result = new ModValidator().validate(modContent, 'test.txt');

      expectValid(result);
    });

    test('detects mismatched IDs in action structure', () => {
      const modContent = `[Action] ID=test1;
[ActionAoE] ID=test2;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectMessage(result, { text: 'does not match', severity: 'error' });
    });

    test('detects missing ActionAoE', () => {
      const modContent = `[Action] ID=test;
[AvAffecter] ID=test;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectMessage(result, { text: 'must be followed', severity: 'error' });
    });
  });

  describe('Boarding zone travel points', () => {
    const allPoints = [
      ...['', 'B'].flatMap(set => Array.from({ length: 10 }, (_, i) => `travelPoint_${i}${set}`)),
      'travelPoint_0C',
      'travelPoint_1C',
    ];
    const validateZone = (zoneId: string, points: string[]) =>
      new ModValidator().validate(
        [`[Zone]\n\tID=${zoneId};`, ...points.map(id => `[Item] ID=${id}; q=1; x=1; y=1;`)].join('\n'),
        'test.txt'
      );

    test('accepts a boarding zone with every point', () => {
      expectValid(validateZone('bz_myship', allPoints));
    });

    test.each([
      ['travelPoint_9', 'error'],
      ['travelPoint_0B', 'error'],
      ['travelPoint_0C', 'warning'],
      ['travelPoint_1C', 'warning'],
    ] as const)('reports only missing %s, as %s', (missing, severity) => {
      const result = validateZone(
        'bz_myship',
        allPoints.filter(id => id !== missing)
      );
      const messages = [...result.errors, ...result.warnings];
      expect(messages).toHaveLength(1);
      expect(messages[0]).toMatchObject({
        severity,
        message: `Boarding zone 'bz_myship' is missing travel points: ${missing}`,
        line: 2,
      });
    });

    test('groups missing points by set', () => {
      const result = validateZone('bz_myship', []);
      expect(result.errors).toHaveLength(2);
      expect(result.warnings).toHaveLength(1);
      expectMessage(result, { text: 'travelPoint_0C, travelPoint_1C', severity: 'warning' });
    });

    test('ignores other zones', () => {
      expectValid(validateZone('port1', []));
    });
  });

  describe('Type aliases', () => {
    test('handles type aliases correctly', () => {
      const modContent = `[AvAffecter] ID=test;
\tactorValue=HP;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectValid(result);
    });

    test('handles functional aliases', () => {
      const modContent = `[AvAffecterAOE] ID=test; [AvAffecterAoE] ID=test2;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectValid(result);
    });
  });

  describe('Vector validation', () => {
    test('validates Vector2 format', () => {
      const modContent = `[Item] ID=test;
\toffset=10,20;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectValid(result);
    });

    test('detects invalid Vector2 format', () => {
      const modContent = `[Item] ID=test;
\toffset=10;`; // offset is Vector2, needs two values

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectMessage(result, { text: 'Invalid Vector2', severity: 'error' });
    });
  });

  describe('Multi-line formulas', () => {
    test('validates multi-line formula', () => {
      const modContent = `[FormulaGlobal] ID=complexFormula;
\tformula=c:HP+
\t\tc:STR*2+
\t\tfloor:c:DEX/2;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectValid(result);
    });
  });

  describe('Comments', () => {
    test('ignores comments in validation', () => {
      const modContent = `-- This is a test item type
[ItemType] ID=test;
-- Comment in the middle of the object
\tweight=1;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectValid(result);
    });
  });

  describe('Empty and whitespace', () => {
    test('validates empty file without errors', () => {
      const validator = new ModValidator();
      const result = validator.validate('', 'test.txt');

      expectValid(result);
    });

    test('handles whitespace-only file', () => {
      const validator = new ModValidator();
      const result = validator.validate('   \n\n\t\t\n   ', 'test.txt');

      expectValid(result);
    });

    test('allows empty property values', () => {
      const modContent = `[ItemType] ID=test;
\tdescription=;`;

      const validator = new ModValidator();
      const result = validator.validate(modContent, 'test.txt');

      expectValid(result);
    });
  });
});
