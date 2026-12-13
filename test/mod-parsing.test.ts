/**
 * Mod File Parsing Tests
 * Tests that mod files are correctly parsed into structured objects
 */

import { describe, test, expect } from 'vitest';
import { ModParser } from '../src/parser.js';
import { expectMessage, expectValid } from './test-utils.js';

describe('Mod File Parsing', () => {
  describe('Simple object parsing', () => {
    test('parses single object with one property', () => {
      const input = '[Action] ID=test;';
      const parser = new ModParser(input, 'test.txt');
      const { objects, errors } = parser.parse();

      expectValid(errors);
      expect(objects).toHaveLength(1);
      expect(objects[0]?.type).toBe('Action');
      expect(objects[0]?.properties.size).toBe(1);
      expect(objects[0]?.properties.get('ID')?.value).toBe('test');
    });

    test('parses single object with multiple properties on same line', () => {
      const input = '[Action] ID=test; applyWeaponBuffs=true;';
      const parser = new ModParser(input, 'test.txt');
      const { objects, errors } = parser.parse();

      expectValid(errors);
      expect(objects).toHaveLength(1);
      expect(objects[0]?.properties.size).toBe(2);
      expect(objects[0]?.properties.get('ID')?.value).toBe('test');
      expect(objects[0]?.properties.get('applyWeaponBuffs')?.value).toBe('true');
    });

    test('parses single object with properties on multiple lines', () => {
      const input = `[Action] ID=test;
\tapplyWeaponBuffs=true;
\tcasterAnimation=broadswing;`;
      const parser = new ModParser(input, 'test.txt');
      const { objects, errors } = parser.parse();

      expectValid(errors);
      expect(objects).toHaveLength(1);
      expect(objects[0]?.properties.size).toBe(3);
      expect(objects[0]?.properties.get('ID')?.value).toBe('test');
      expect(objects[0]?.properties.get('applyWeaponBuffs')?.value).toBe('true');
      expect(objects[0]?.properties.get('casterAnimation')?.value).toBe('broadswing');
    });
  });

  describe('Multiple objects', () => {
    test('parses multiple objects in sequence', () => {
      const input = `[Action] ID=test;
[Item] ID=sword;`;
      const parser = new ModParser(input, 'test.txt');
      const { objects, errors } = parser.parse();

      expectValid(errors);
      expect(objects).toHaveLength(2);
      expect(objects[0]?.type).toBe('Action');
      expect(objects[1]?.type).toBe('Item');
    });

    test('links objects with previousObject and nextObject', () => {
      const input = `[Action] ID=test;
[ActionAoE] ID=test;
[AvAffecter] ID=test;`;
      const parser = new ModParser(input, 'test.txt');
      const { objects } = parser.parse();

      expect(objects).toHaveLength(3);
      expect(objects[0]?.previousObject).toBeNull();
      expect(objects[0]?.nextObject).toBe(objects[1]);
      expect(objects[1]?.previousObject).toBe(objects[0]);
      expect(objects[1]?.nextObject).toBe(objects[2]);
      expect(objects[2]?.previousObject).toBe(objects[1]);
      expect(objects[2]?.nextObject).toBeNull();
    });
  });

  describe('Multi-line property values', () => {
    test('handles formula spanning multiple lines', () => {
      const input = `[FormulaGlobal] ID=test;
\tformula=c:HP+
\t\tc:STR*2+
\t\t5;`;
      const parser = new ModParser(input, 'test.txt');
      const { objects, errors } = parser.parse();

      expectValid(errors);
      expect(objects).toHaveLength(1);
      const formula = objects[0]?.properties.get('formula')?.value;
      expect(formula).toBe('c:HP+\n\t\tc:STR*2+\n\t\t5');
    });
  });

  describe('Dynamic text tags in property values', () => {
    test('parses dynamic text tag with = in argument', () => {
      const input = '[ItemType] ID=foo; name=<textIf=  and Burn=c:rank-2>;';
      const parser = new ModParser(input, 'test.txt');
      const { objects, errors } = parser.parse();

      expectValid(errors);
      expect(objects).toHaveLength(1);
      expect(objects[0]?.properties.size).toBe(2);
      expect(objects[0]?.properties.get('name')?.value).toBe('<textIf=  and Burn=c:rank-2>');
    });

    test('parses multiple dynamic text tags with = in arguments', () => {
      const input = '[ItemType] ID=foo; name=<color=red=>Hello<color=> <textIf=World=c:HP>;';
      const parser = new ModParser(input, 'test.txt');
      const { objects, errors } = parser.parse();

      expectValid(errors);
      expect(objects).toHaveLength(1);
      expect(objects[0]?.properties.get('name')?.value).toBe('<color=red=>Hello<color=> <textIf=World=c:HP>');
    });

    test('parses property after dynamic text tag value', () => {
      const input = '[ItemType] ID=foo; name=<n=>; tooltip=test;';
      const parser = new ModParser(input, 'test.txt');
      const { objects, errors } = parser.parse();

      expectValid(errors);
      expect(objects).toHaveLength(1);
      expect(objects[0]?.properties.size).toBe(3);
      expect(objects[0]?.properties.get('name')?.value).toBe('<n=>');
      expect(objects[0]?.properties.get('tooltip')?.value).toBe('test');
    });
  });

  describe('Comments', () => {
    test('ignores comment lines', () => {
      const input = `-- This is a comment
[Action] ID=test;
-- Another comment
\tapplyWeaponBuffs=true;`;
      const parser = new ModParser(input, 'test.txt');
      const { objects, errors } = parser.parse();

      expectValid(errors);
      expect(objects).toHaveLength(1);
      expect(objects[0]?.properties.size).toBe(2);
    });
  });

  describe('Position tracking', () => {
    test('tracks object type position', () => {
      const input = '[Action] ID=test;';
      const parser = new ModParser(input, 'test.txt');
      const { objects } = parser.parse();

      const obj = objects[0];
      expect(obj?.typeStartLine).toBe(1);
      expect(obj?.typeStartColumn).toBe(1);
      expect(obj?.typeEndColumn).toBe(7); // "Action" is 6 characters, ends at column 7
    });

    test('tracks property name and value positions', () => {
      const input = '[Action] ID=test;';
      const parser = new ModParser(input, 'test.txt');
      const { objects } = parser.parse();

      const propInfo = objects[0]?.properties.get('ID');
      expect(propInfo?.nameStartLine).toBe(1);
      expect(propInfo?.valueStartLine).toBe(1);
      expect(propInfo?.value).toBe('test');
    });
  });

  describe('Special property prefixes', () => {
    test('parses properties with ! prefix', () => {
      const input = '[Action] !element=fire,ice;';
      const parser = new ModParser(input, 'test.txt');
      const { objects, errors } = parser.parse();

      expectValid(errors);
      expect(objects[0]?.properties.has('!element')).toBe(true);
      expect(objects[0]?.properties.get('!element')?.value).toBe('fire,ice');
    });

    test('parses properties with + suffix', () => {
      const input = '[Trigger] topX+=5;';
      const parser = new ModParser(input, 'test.txt');
      const { objects, errors } = parser.parse();

      expectValid(errors);
      expect(objects[0]?.properties.has('topX+')).toBe(true);
    });
  });

  describe('Error handling', () => {
    test('reports missing closing bracket', () => {
      const input = '[Action ID=test;';
      const parser = new ModParser(input, 'test.txt');
      const { errors } = parser.parse();

      expectMessage(errors, { text: 'Expected ]', severity: 'error' });
    });

    test('reports unexpected tokens outside object definition', () => {
      const input = 'invalidToken=value;';
      const parser = new ModParser(input, 'test.txt');
      const { errors } = parser.parse();

      expectMessage(errors, { text: 'Unexpected token', severity: 'error' });
    });
  });

  describe('Empty and whitespace handling', () => {
    test('parses empty file', () => {
      const input = '';
      const parser = new ModParser(input, 'test.txt');
      const { objects, errors } = parser.parse();

      expectValid(errors);
      expect(objects).toHaveLength(0);
    });

    test('ignores leading and trailing whitespace', () => {
      const input = `

[Action] ID=test;

`;
      const parser = new ModParser(input, 'test.txt');
      const { objects, errors } = parser.parse();

      expectValid(errors);
      expect(objects).toHaveLength(1);
    });

    test('handles tabs and spaces in indentation', () => {
      const input = `[Action] ID=test;
\t\tapplyWeaponBuffs=true;
  \t  casterAnimation=broadswing;`;
      const parser = new ModParser(input, 'test.txt');
      const { objects, errors } = parser.parse();

      expectValid(errors);
      expect(objects[0]?.properties.size).toBe(3);
    });
  });

  describe('Type aliases', () => {
    test('parses objects with aliased types', () => {
      const input = `[AvAffecter] ID=test;
[AvAffecterAoE] ID=test;`;
      const parser = new ModParser(input, 'test.txt');
      const { objects, errors } = parser.parse();

      expectValid(errors);
      expect(objects).toHaveLength(2);
      expect(objects[0]?.type).toBe('AvAffecter');
      expect(objects[1]?.type).toBe('AvAffecterAoE');
    });
  });

  describe('Pattern fields', () => {
    test('parses numbered pattern fields', () => {
      const input = `[Action] bodyPart1=head; bodyPart2=chest;`;
      const parser = new ModParser(input, 'test.txt');
      const { objects, errors } = parser.parse();

      expectValid(errors);
      expect(objects[0]?.properties.has('bodyPart1')).toBe(true);
      expect(objects[0]?.properties.has('bodyPart2')).toBe(true);
    });
  });

  describe('Dictionary property values', () => {
    test('parses dictionary entry as key=value within the property value', () => {
      const input = '[ActorType] ID=foo;\n\tdefaultBodyPartSprites=armR=ekrast_armR;';
      const parser = new ModParser(input, 'test.txt');
      const { objects, errors } = parser.parse();

      expectValid(errors);
      expect(objects).toHaveLength(1);
      // The dictionary entry 'armR=ekrast_armR' should be the value of defaultBodyPartSprites,
      // not parsed as a separate property named 'armR'
      expect(objects[0]?.properties.has('defaultBodyPartSprites')).toBe(true);
      expect(objects[0]?.properties.get('defaultBodyPartSprites')?.value).toBe('armR=ekrast_armR');
      expect(objects[0]?.properties.has('armR')).toBe(false);
    });

    test('parses multiple dictionary entries as separate properties', () => {
      const input = '[ActorType] ID=foo;\n\tdefaultBodyPartSprites=armR=ekrast_armR;\n\tdefaultBodyPartSprites=armL=ekrast_armL;';
      const parser = new ModParser(input, 'test.txt');
      const { objects, errors } = parser.parse();

      expectValid(errors);
      expect(objects).toHaveLength(1);
      expect(objects[0]?.properties.has('defaultBodyPartSprites')).toBe(true);
      expect(objects[0]?.properties.get('defaultBodyPartSprites')?.value).toBe('armR=ekrast_armR');
      // Second entry gets a '+' suffix to avoid key collision
      expect(objects[0]?.properties.has('defaultBodyPartSprites+')).toBe(true);
      expect(objects[0]?.properties.get('defaultBodyPartSprites+')?.value).toBe('armL=ekrast_armL');
    });

    test('still parses two properties on the same line with semicolons', () => {
      const input = '[Action] ID=test; applyWeaponBuffs=true;';
      const parser = new ModParser(input, 'test.txt');
      const { objects, errors } = parser.parse();

      expectValid(errors);
      expect(objects[0]?.properties.get('ID')?.value).toBe('test');
      expect(objects[0]?.properties.get('applyWeaponBuffs')?.value).toBe('true');
    });

    test('does not treat dynamic text tag with = as a dictionary entry', () => {
      const input = '[ItemType] ID=foo; name=<color=red>Hello</color>;';
      const parser = new ModParser(input, 'test.txt');
      const { objects, errors } = parser.parse();

      expectValid(errors);
      expect(objects[0]?.properties.size).toBe(2);
      expect(objects[0]?.properties.get('name')?.value).toBe('<color=red>Hello</color>');
      expect(objects[0]?.properties.has('color')).toBe(false);
    });
  });

  describe('Whitespace around values', () => {
    const parseProp = (input: string, name: string) => {
      const { objects, errors } = new ModParser(input, 'test.txt').parse();
      expectValid(errors);
      return objects[0]?.properties.get(name);
    };

    test.each<[string, string, string, number[], string?]>([
      ['spaces', '[Action] ID= a b ;', 'a b', [1, 13, 1, 16]],
      ['tabs', '[Action] ID=\ttest\t;', 'test', [1, 13, 1, 17]],
      ['value on the next line', '[Action] ID= \n\ttest \n ;', 'test', [2, 1, 2, 5]],
      ['multi-line value', '[Action] ID= 1\n\t+2 ;', '1\n\t+2', [1, 13, 2, 3]],
      ['dictionary entry', '[Action] ID= a=b ;', 'a=b', [1, 13, 1, 16], 'a=b '], // The lexer drops the leading space
      ['only whitespace', '[Action] ID= ;', '', [1, 12, 1, 13]],
      ['non-breaking space is kept, as in the game', '[Action] ID= test\u00a0;', 'test\u00a0', [1, 13, 1, 18]],
    ])('%s', (_name, input, value, position, rawValue?: string) => {
      const prop = parseProp(input, 'ID');
      expect(prop?.value).toBe(value);
      expect(prop?.rawValue).toBe(rawValue ?? input.slice('[Action] ID='.length, -1));
      expect([prop?.valueStartLine, prop?.valueStartColumn, prop?.valueEndLine, prop?.valueEndColumn]).toEqual(
        position
      );
    });
  });
});
