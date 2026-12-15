import { describe, expect, it } from 'vitest';
import { PRICE_RANGE_CENTS, isPriceInRange, missingDocuments } from './teacher-rules';

describe('isPriceInRange', () => {
  describe.each(['INDIVIDUAL', 'GROUP'] as const)('clase %s', (classType) => {
    const { min, max } = PRICE_RANGE_CENTS[classType];

    it('acepta los extremos del rango (inclusivos)', () => {
      expect(isPriceInRange(classType, min)).toBe(true);
      expect(isPriceInRange(classType, max)).toBe(true);
    });

    it('acepta un valor intermedio', () => {
      expect(isPriceInRange(classType, Math.round((min + max) / 2))).toBe(true);
    });

    it('rechaza un centavo por debajo del mínimo o por encima del máximo', () => {
      expect(isPriceInRange(classType, min - 1)).toBe(false);
      expect(isPriceInRange(classType, max + 1)).toBe(false);
    });

    it('rechaza montos que no son enteros (el dinero va siempre en centavos)', () => {
      expect(isPriceInRange(classType, min + 0.5)).toBe(false);
    });

    it('rechaza NaN, infinito, cero y negativos', () => {
      for (const value of [Number.NaN, Number.POSITIVE_INFINITY, 0, -min]) {
        expect(isPriceInRange(classType, value)).toBe(false);
      }
    });
  });

  it('usa el rango propio de cada tipo de clase', () => {
    // Un precio grupal válido puede quedar por debajo del mínimo individual.
    const groupOnly = PRICE_RANGE_CENTS.GROUP.min;
    expect(groupOnly).toBeLessThan(PRICE_RANGE_CENTS.INDIVIDUAL.min);
    expect(isPriceInRange('GROUP', groupOnly)).toBe(true);
    expect(isPriceInRange('INDIVIDUAL', groupOnly)).toBe(false);
  });
});

describe('missingDocuments', () => {
  it('estudiante avanzado sin documentos: faltan los dos certificados', () => {
    expect(missingDocuments('ADVANCED_STUDENT', [])).toEqual([
      'STUDENT_CERTIFICATE',
      'APPROVED_SUBJECTS_CERTIFICATE',
    ]);
  });

  it('estudiante avanzado con un certificado: falta el otro', () => {
    expect(missingDocuments('ADVANCED_STUDENT', ['STUDENT_CERTIFICATE'])).toEqual([
      'APPROVED_SUBJECTS_CERTIFICATE',
    ]);
  });

  it('estudiante avanzado con los dos certificados: no falta nada', () => {
    expect(
      missingDocuments('ADVANCED_STUDENT', [
        'APPROVED_SUBJECTS_CERTIFICATE',
        'STUDENT_CERTIFICATE',
      ]),
    ).toEqual([]);
  });

  it('a un estudiante avanzado no le alcanza el título', () => {
    expect(missingDocuments('ADVANCED_STUDENT', ['DEGREE'])).toHaveLength(2);
  });

  it('graduado sin documentos: falta el título', () => {
    expect(missingDocuments('GRADUATE', [])).toEqual(['DEGREE']);
  });

  it('graduado con título: no falta nada, aunque suba otros documentos o repetidos', () => {
    expect(missingDocuments('GRADUATE', ['DEGREE'])).toEqual([]);
    expect(missingDocuments('GRADUATE', ['STUDENT_CERTIFICATE', 'DEGREE', 'DEGREE'])).toEqual([]);
  });

  it('a un graduado no le alcanzan los certificados de estudiante', () => {
    expect(
      missingDocuments('GRADUATE', ['STUDENT_CERTIFICATE', 'APPROVED_SUBJECTS_CERTIFICATE']),
    ).toEqual(['DEGREE']);
  });
});
