import { describe, expect, it } from 'vitest';
import { paymentAliasSchema, teacherPaymentInfoSchema } from './booking';

describe('paymentAliasSchema', () => {
  it.each(['juan.perez', 'MI-ALIAS.MP', 'abc123', 'a.b-c.d', 'x'.repeat(6), 'y'.repeat(20)])(
    'acepta "%s"',
    (alias) => {
      expect(paymentAliasSchema.parse(alias)).toBe(alias);
    },
  );

  it('quita los espacios del principio y del final, y respeta mayúsculas', () => {
    expect(paymentAliasSchema.parse('  Juan.Perez.MP \n')).toBe('Juan.Perez.MP');
  });

  it('cuenta el largo después de quitar los espacios', () => {
    expect(paymentAliasSchema.safeParse('  abcde  ').success).toBe(false);
  });

  it.each([
    ['vacío', ''],
    ['5 caracteres', 'abcde'],
    ['21 caracteres', 'z'.repeat(21)],
  ])('rechaza un alias de largo inválido (%s)', (_caso, alias) => {
    const result = paymentAliasSchema.safeParse(alias);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      'El alias tiene que tener entre 6 y 20 caracteres',
    );
  });

  it.each([
    ['espacio en el medio', 'juan perez'],
    ['guion bajo', 'juan_perez'],
    ['eñe', 'muñeca.mp'],
    ['tilde', 'josé.perez'],
    ['arroba', 'juan@perez'],
    ['barra', 'juan/perez'],
  ])('rechaza caracteres no permitidos (%s)', (_caso, alias) => {
    const result = paymentAliasSchema.safeParse(alias);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      'El alias solo puede tener letras, números, punto y guion',
    );
  });

  it('rechaza valores que no son texto', () => {
    expect(paymentAliasSchema.safeParse(12345678).success).toBe(false);
    expect(paymentAliasSchema.safeParse(null).success).toBe(false);
  });
});

describe('teacherPaymentInfoSchema', () => {
  it('acepta alias y titular, sin espacios de más', () => {
    expect(
      teacherPaymentInfoSchema.parse({
        paymentAlias: ' lucia.mp ',
        paymentHolderName: ' Lucía Pérez ',
      }),
    ).toEqual({ paymentAlias: 'lucia.mp', paymentHolderName: 'Lucía Pérez' });
  });

  it('explica en español un titular demasiado corto o largo', () => {
    const short = teacherPaymentInfoSchema.safeParse({
      paymentAlias: 'lucia.mp',
      paymentHolderName: ' Al ',
    });
    expect(short.success).toBe(false);
    expect(short.error?.issues[0]?.message).toBe(
      'Escribí el nombre del titular (mínimo 3 caracteres)',
    );
    const long = teacherPaymentInfoSchema.safeParse({
      paymentAlias: 'lucia.mp',
      paymentHolderName: 'a'.repeat(121),
    });
    expect(long.error?.issues[0]?.message).toBe(
      'El nombre del titular puede tener hasta 120 caracteres',
    );
  });
});
