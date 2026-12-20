import net from 'node:net';
import { AppError, badRequest } from './errors.js';

/**
 * Security of uploaded files (messaging attachments, profile photos).
 * Principle: neither the name nor the type announced by the client is trusted. The type comes from the CONTENT, the list of formats is
 * closed, any active content is refused, and when read the files are served isolated (see chat.js: nosniff + CSP sandbox).
 *
 *  1. allow-list of formats recognised by their magic bytes (raster images, PDF, Office, zip, text); SVG and HTML excluded
 *  2. executables and scripts refused whatever their name (PE/MZ, ELF, Mach-O, shebang, <script>/<html> tags...)
 *  3. PDF: PDFs with active content refused (JavaScript, program launch, open action, embedded file)
 *  4. Office / zip: macros (vbaProject.bin), ActiveX and archives containing an executable refused
 *  5. CSV: cells that would start a formula refused (formula injection in Excel)
 *  6. images: capped dimensions for PNGs (decompression bomb); GIF/JPEG/WebP served with nosniff + sandbox
 *  7. sanitised file name (no path, control characters or bidirectional override) and extension aligned with the type
 *  8. optional ClamAV antivirus (CLAMD_HOST): if configured and unreachable, the upload is refused (fail closed)
 */
const OOXML = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};
export const IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);
const EXT = {
  'image/png': ['png'], 'image/jpeg': ['jpg', 'jpeg'], 'image/gif': ['gif'], 'image/webp': ['webp'], 'application/pdf': ['pdf'],
  'application/zip': ['zip'], 'text/csv': ['csv'], 'text/plain': ['txt', 'log', 'md'], ...Object.fromEntries(Object.entries(OOXML).map(([e, m]) => [m, [e]])),
};
const MAX_PNG_SIDE = 12000;

const at = (buf, i, s) => buf.length >= i + s.length && buf.subarray(i, i + s.length).toString('latin1') === s;

/** Real type from the magic bytes; null if the format is not in the allow-list. */
export function sniffFile(buf, name = '') {
  const ext = String(name).toLowerCase().split('.').pop();
  if (buf.length > 8 && buf[0] === 0x89 && at(buf, 1, 'PNG')) return 'image/png';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (at(buf, 0, 'GIF87a') || at(buf, 0, 'GIF89a')) return 'image/gif';
  if (at(buf, 0, 'RIFF') && at(buf, 8, 'WEBP')) return 'image/webp';
  if (at(buf, 0, '%PDF-')) return 'application/pdf';
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) return OOXML[ext] ?? 'application/zip';
  if (['txt', 'csv', 'log', 'md'].includes(ext) && !buf.subarray(0, 4096).includes(0)) return ext === 'csv' ? 'text/csv' : 'text/plain';
  return null;
}

const EXECUTABLE = [
  (b) => b[0] === 0x4d && b[1] === 0x5a,                                   // PE (Windows .exe/.dll)
  (b) => b[0] === 0x7f && at(b, 1, 'ELF'),                                 // ELF (Linux)
  (b) => [0xfeedface, 0xfeedfacf, 0xcafebabe, 0xcffaedfe, 0xcefaedfe].includes(b.length >= 4 ? b.readUInt32BE(0) : 0), // Mach-O / classe Java
  (b) => b[0] === 0x23 && b[1] === 0x21,                                   // #! script
];
const ACTIVE_TEXT = /<\s*(script|html|iframe|object|embed|svg|body|meta|link|style)\b|javascript\s*:|\bon(error|load|click)\s*=/i;
const PDF_ACTIVE = /\/(JavaScript|JS|Launch|OpenAction|AA|EmbeddedFile|RichMedia|XFA|SubmitForm|GoToR)\b/;
const ZIP_BAD_ENTRY = /\.(exe|dll|bat|cmd|com|scr|msi|ps1|vbs|vbe|js|jse|jar|lnk|hta|cpl|reg|sh|apk)(?![A-Za-z0-9])/i;

function pngSize(buf) {
  if (!at(buf, 12, 'IHDR') || buf.length < 24) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

/** Sanitises the name: no path, control characters or direction override (RLO), and an extension consistent with the content. */
export function safeName(raw, mime) {
  let n = String(raw).normalize('NFC').replace(/[\\/]/g, '_').replace(/[\u0000-\u001f\u007f"<>|:*?‪-‮⁦-⁩​-‏]/g, '').trim();
  n = n.replace(/^\.+/, '').slice(-150) || 'fichier';
  const allowed = EXT[mime] ?? [];
  const m = n.match(/\.([A-Za-z0-9]{1,8})$/);
  if (!m || !allowed.includes(m[1].toLowerCase())) n = `${m ? n.slice(0, -m[0].length) : n}.${allowed[0] ?? 'bin'}`; // « photo.exe » contenant un PNG devient « photo.png »
  // Several successive extensions (invoice.pdf.exe): only the last dot is kept as the extension.
  return n.replace(/\.(?=[^.]*\.[^.]+$)/g, '_');
}

/**
 * Checks a file and returns { mime, name }; throws an explicit 400 error otherwise.
 * `only` restricts the accepted types (e.g. images for a profile photo).
 */
export function inspectFile(buf, rawName, { only = null } = {}) {
  if (!buf.length) throw badRequest('Fichier vide');
  if (EXECUTABLE.some((f) => f(buf))) throw badRequest('Executable file refused');
  const mime = sniffFile(buf, rawName);
  if (!mime) throw badRequest('File type not allowed (images, PDF, Office documents, zip, text and CSV only)');
  if (only && !only.has(mime)) throw badRequest('This file type is not accepted here');

  const head = buf.subarray(0, 16384).toString('latin1');
  if (IMAGE_MIMES.has(mime)) {
    if (ACTIVE_TEXT.test(head)) throw badRequest('Image refused: active content detected'); // image/HTML polyglot
    if (mime === 'image/png') {
      const d = pngSize(buf);
      if (!d || d.w < 1 || d.h < 1 || d.w > MAX_PNG_SIDE || d.h > MAX_PNG_SIDE) throw badRequest('Invalid or oversized PNG image');
    }
  } else if (mime === 'application/pdf') {
    if (PDF_ACTIVE.test(buf.toString('latin1'))) throw badRequest('PDF refused: it contains active content (JavaScript, program launch or embedded file)');
  } else if (mime === 'application/zip' || mime.startsWith('application/vnd.openxmlformats')) {
    const s = buf.toString('latin1');
    if (/vbaProject\.bin|activeX\d*\.(xml|bin)|\.docm|\.xlsm|\.pptm/i.test(s)) throw badRequest('Document refused: it contains macros or ActiveX controls');
    if (ZIP_BAD_ENTRY.test(s)) throw badRequest('Archive refused: it contains a program or a script');
  } else if (mime === 'text/csv') {
    const t = buf.toString('utf8');
    if (/(^|[,;\t\r\n])\s*["']?(=|@|[+-][A-Za-z(@])/.test(t)) throw badRequest('CSV refused: a cell starts with a formula (=, +, -, @)');
  } else if (mime === 'text/plain' && ACTIVE_TEXT.test(head)) {
    throw badRequest('Text refused: active content detected');
  }
  return { mime, name: safeName(rawName, mime) };
}

/**
 * ClamAV antivirus scan (clamd INSTREAM protocol). Optional: without CLAMD_HOST, no scan is done.
 * Configured but unreachable: the upload is refused rather than accepting an unscanned file.
 */
export async function scanFile(buf) {
  const host = process.env.CLAMD_HOST;
  if (!host) return;
  const port = Number(process.env.CLAMD_PORT || 3310);
  const verdict = await new Promise((resolve, reject) => {
    const sock = net.connect({ host, port });
    let out = '';
    sock.setTimeout(15_000, () => { sock.destroy(); reject(new Error('timeout')); });
    sock.on('error', reject);
    sock.on('data', (d) => { out += d.toString('utf8'); });
    sock.on('end', () => resolve(out.replace(/\0/g, '').trim()));
    sock.write('zINSTREAM\0');
    for (let i = 0; i < buf.length; i += 65536) {
      const chunk = buf.subarray(i, i + 65536);
      const len = Buffer.alloc(4); len.writeUInt32BE(chunk.length);
      sock.write(len); sock.write(chunk);
    }
    sock.end(Buffer.alloc(4)); // end of stream: length 0
  }).catch(() => null);
  if (verdict === null) throw new AppError(503, 'scan_unavailable', 'Antivirus scan unavailable: file refused as a precaution');
  if (/FOUND$/.test(verdict)) throw badRequest('File refused: the antivirus detected a threat');
  if (!/OK$/.test(verdict)) throw new AppError(503, 'scan_unavailable', 'Antivirus scan unavailable: file refused as a precaution');
}
