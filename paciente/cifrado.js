// Cifrado del diario, en el teléfono del paciente.
//
// El diario sale del teléfono ya cifrado: la base de datos, EJE y el
// terapeuta solo ven texto opaco. La clave sale de un CÓDIGO DE RECUPERACIÓN
// que se genera en el teléfono y solo conoce el paciente:
//
//   20 bytes aleatorios (160 bits) → código de 32 caracteres en base32
//   Crockford, en grupos de 4 → SHA-256 → clave AES-GCM de 256 bits.
//
// Si el paciente pierde el código, el diario no se puede recuperar. Eso es lo
// que hace que la promesa "solo tú lo lees" sea cierta.

const ALFABETO = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';   // Crockford: sin I, L, O, U

function aBase32(bytes) {
  let bits = 0, valor = 0, salida = '';
  for (const b of bytes) {
    valor = (valor << 8) | b; bits += 8;
    while (bits >= 5) { salida += ALFABETO[(valor >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) salida += ALFABETO[(valor << (5 - bits)) & 31];
  return salida;
}

function deBase32(texto) {
  // Tolerante con lo que un humano escribe: minúsculas, guiones, espacios y
  // las letras que se confunden con números.
  const limpio = texto.toUpperCase().replace(/[\s-]/g, '')
    .replace(/[IL]/g, '1').replace(/O/g, '0').replace(/U/g, 'V');
  let bits = 0, valor = 0; const bytes = [];
  for (const c of limpio) {
    const i = ALFABETO.indexOf(c);
    if (i < 0) throw new Error('El código tiene caracteres que no reconozco');
    valor = (valor << 5) | i; bits += 5;
    if (bits >= 8) { bytes.push((valor >>> (bits - 8)) & 255); bits -= 8; }
  }
  return new Uint8Array(bytes);
}

function b64(buf) {
  // Por trozos: una entrada larga del diario reventaría la pila con un spread.
  const bytes = new Uint8Array(buf); let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export function generarCodigo() {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  return aBase32(bytes).match(/.{1,4}/g).join('-');
}

export function normalizarCodigo(texto) {
  const bytes = deBase32(texto);
  if (bytes.length !== 20) throw new Error('El código debe tener 32 caracteres');
  return aBase32(bytes).match(/.{1,4}/g).join('-');
}

export async function claveDesdeCodigo(codigo) {
  const bytes = deBase32(codigo);
  if (bytes.length !== 20) throw new Error('El código debe tener 32 caracteres');
  const material = await crypto.subtle.digest('SHA-256', bytes);
  return crypto.subtle.importKey('raw', material, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function cifrar(clave, objeto) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const datos = new TextEncoder().encode(JSON.stringify(objeto));
  const cifrado = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, clave, datos);
  return { cifrado: b64(cifrado), iv: b64(iv) };
}

export async function descifrar(clave, { cifrado, iv }) {
  const datos = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: deB64(iv) }, clave, deB64(cifrado));
  return JSON.parse(new TextDecoder().decode(datos));
}

// El verificador: un valor conocido, cifrado con la clave. Si al cambiar de
// teléfono el código descifra el verificador, es el código correcto.
const MARCA = 'dafne-diario-v1';
export const crearVerificador = (clave) => cifrar(clave, { marca: MARCA });
export async function codigoCorrecto(clave, verificador) {
  try { return (await descifrar(clave, verificador)).marca === MARCA; }
  catch { return false; }
}
