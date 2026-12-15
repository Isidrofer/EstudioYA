import { describe, expect, it } from 'vitest';
import { detectFileType } from './file-type';

const bytes = (...values: number[]) => Buffer.from(values);
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

describe('detectFileType', () => {
  it('detecta un PDF por "%PDF-"', () => {
    expect(detectFileType(Buffer.from('%PDF-1.7\n%âãÏÓ\n', 'latin1'))).toEqual({
      mime: 'application/pdf',
      ext: 'pdf',
    });
  });

  it('detecta un PNG por su firma de 8 bytes', () => {
    expect(detectFileType(bytes(...PNG_SIGNATURE, 0x00, 0x00, 0x00, 0x0d))).toEqual({
      mime: 'image/png',
      ext: 'png',
    });
  });

  it.each([0xe0, 0xe1, 0xdb])('detecta un JPG (FF D8 FF %d)', (marker) => {
    expect(detectFileType(bytes(0xff, 0xd8, 0xff, marker, 0x00))).toEqual({
      mime: 'image/jpeg',
      ext: 'jpg',
    });
  });

  it('acepta archivos que son exactamente la firma', () => {
    expect(detectFileType(Buffer.from('%PDF-'))?.ext).toBe('pdf');
    expect(detectFileType(bytes(...PNG_SIGNATURE))?.ext).toBe('png');
    expect(detectFileType(bytes(0xff, 0xd8, 0xff))?.ext).toBe('jpg');
  });

  it('devuelve null con un archivo vacío', () => {
    expect(detectFileType(Buffer.alloc(0))).toBeNull();
  });

  it('devuelve null con firmas truncadas', () => {
    expect(detectFileType(Buffer.from('%PDF'))).toBeNull();
    expect(detectFileType(bytes(...PNG_SIGNATURE.slice(0, 7)))).toBeNull();
    expect(detectFileType(bytes(0xff, 0xd8))).toBeNull();
  });

  it('devuelve null con firmas casi correctas', () => {
    expect(detectFileType(Buffer.from('%pdf-1.7'))).toBeNull();
    expect(detectFileType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x00))).toBeNull();
    expect(detectFileType(bytes(0xff, 0xd8, 0xfe))).toBeNull();
  });

  it('no se deja engañar por una firma que no está al principio', () => {
    expect(detectFileType(Buffer.from(' %PDF-1.7'))).toBeNull();
  });

  it.each([
    ['GIF', Buffer.from('GIF89a')],
    ['ZIP / DOCX', bytes(0x50, 0x4b, 0x03, 0x04)],
    ['ejecutable de Windows', Buffer.from('MZ\x90\x00', 'latin1')],
    ['HTML', Buffer.from('<!DOCTYPE html><html>')],
    ['texto', Buffer.from('hola, esto es un certificado')],
  ])('rechaza formatos no permitidos (%s)', (_caso, buffer) => {
    expect(detectFileType(buffer)).toBeNull();
  });
});
