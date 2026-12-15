/**
 * Quita los metadatos de una imagen JPG o PNG antes de publicarla (foto de perfil, BE-13).
 * Las fotos de celular guardan en EXIF la ubicación GPS, el modelo del teléfono y la fecha:
 * nada de eso se publica. Solo se conserva la ORIENTACIÓN, para que la foto no se vea girada.
 *
 * Sin dependencias: recorre los segmentos del JPG y los chunks del PNG. No re-codifica la imagen
 * (no cambia tamaño ni calidad). Devuelve null si el archivo está dañado o no se puede leer.
 * Cuando se puedan sumar dependencias, conviene reemplazarlo por `sharp` y además redimensionar.
 */
export function stripImageMetadata(
  buffer: Buffer,
  mime: 'image/jpeg' | 'image/png',
): Buffer | null {
  return mime === 'image/jpeg' ? stripJpeg(buffer) : stripPng(buffer);
}

// ───────────── JPG ─────────────

const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const APP1 = 0xe1; // EXIF y XMP (pueden traer GPS)
const APP13 = 0xed; // IPTC / Photoshop
const COM = 0xfe; // comentarios
const EXIF_HEADER = Buffer.from('Exif\0\0', 'latin1');

function stripJpeg(buf: Buffer): Buffer | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== SOI) return null;

  const kept: Buffer[] = [];
  let orientation: number | null = null;
  let i = 2;

  while (i + 1 < buf.length) {
    if (buf[i] !== 0xff) return null;
    while (i + 1 < buf.length && buf[i + 1] === 0xff) i++; // bytes de relleno 0xFF
    const marker = buf[i + 1];
    if (marker === undefined) return null;

    // Marcadores sin longitud.
    if (marker === EOI) return null; // terminó sin datos de imagen
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      kept.push(buf.subarray(i, i + 2));
      i += 2;
      continue;
    }

    if (i + 4 > buf.length) return null;
    const length = buf.readUInt16BE(i + 2); // incluye los 2 bytes del largo
    const end = i + 2 + length;
    if (length < 2 || end > buf.length) return null;

    if (marker === SOS) {
      // Desde acá son los datos de la imagen: se copian tal cual hasta el final.
      kept.push(buf.subarray(i));
      const exif = orientation && orientation !== 1 ? [minimalExifSegment(orientation)] : [];
      return Buffer.concat([buf.subarray(0, 2), ...exif, ...kept]);
    }

    const payload = buf.subarray(i + 4, end);
    if (marker === APP1) {
      if (payload.subarray(0, EXIF_HEADER.length).equals(EXIF_HEADER)) {
        orientation ??= readExifOrientation(payload.subarray(EXIF_HEADER.length));
      }
    } else if (marker !== APP13 && marker !== COM) {
      kept.push(buf.subarray(i, end));
    }
    i = end;
  }
  return null;
}

/** Lee la orientación (tag 0x0112 del IFD0) de un bloque TIFF de EXIF. */
function readExifOrientation(tiff: Buffer): number | null {
  if (tiff.length < 8) return null;
  const order = tiff.toString('latin1', 0, 2);
  if (order !== 'II' && order !== 'MM') return null;
  const le = order === 'II';
  const u16 = (o: number) => (le ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
  const u32 = (o: number) => (le ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o));

  const ifd = u32(4);
  if (ifd + 2 > tiff.length) return null;
  const entries = u16(ifd);
  for (let k = 0; k < entries; k++) {
    const entry = ifd + 2 + k * 12;
    if (entry + 12 > tiff.length) break;
    if (u16(entry) === 0x0112) {
      const value = u16(entry + 8);
      return value >= 1 && value <= 8 ? value : null;
    }
  }
  return null;
}

/** Segmento APP1 con un EXIF mínimo que solo tiene la orientación. */
function minimalExifSegment(orientation: number): Buffer {
  const tiff = Buffer.alloc(26);
  tiff.write('MM', 0, 'latin1'); // big endian
  tiff.writeUInt16BE(42, 2);
  tiff.writeUInt32BE(8, 4); // IFD0 en el byte 8
  tiff.writeUInt16BE(1, 8); // una sola entrada
  tiff.writeUInt16BE(0x0112, 10); // Orientation
  tiff.writeUInt16BE(3, 12); // tipo SHORT
  tiff.writeUInt32BE(1, 14); // un valor
  tiff.writeUInt16BE(orientation, 18);
  tiff.writeUInt32BE(0, 22); // no hay más IFD
  const payload = Buffer.concat([EXIF_HEADER, tiff]);
  const header = Buffer.from([0xff, APP1, 0, 0]);
  header.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([header, payload]);
}

// ───────────── PNG ─────────────

const PNG_SIGNATURE_LENGTH = 8;
/** Chunks con metadatos: EXIF, textos (autor, software, comentarios) y fecha. */
const PNG_METADATA_CHUNKS = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);

function stripPng(buf: Buffer): Buffer | null {
  const kept: Buffer[] = [buf.subarray(0, PNG_SIGNATURE_LENGTH)];
  let i = PNG_SIGNATURE_LENGTH;
  while (i + 12 <= buf.length) {
    const length = buf.readUInt32BE(i);
    const type = buf.toString('latin1', i + 4, i + 8);
    const end = i + 12 + length; // largo + tipo + datos + CRC
    if (end > buf.length) return null;
    if (!PNG_METADATA_CHUNKS.has(type)) kept.push(buf.subarray(i, end));
    i = end;
    if (type === 'IEND') return Buffer.concat(kept);
  }
  return null;
}
