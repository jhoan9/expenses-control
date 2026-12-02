export function formatCurrency(value: number, currency: 'USD' | 'COP' = 'COP', exchangeRate: number = 1): string {
  if (value === undefined || value === null) return currency === 'USD' ? ConvertoUSDToCOP(0, exchangeRate) : '0';

  let role = '';
  try {
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    role = user.role || '';
  } catch {}

  // Si la moneda es USD, convertir a COP usando la tasa definida
  const actualCurrency = currency === 'USD' ? 'COP' : currency;

  if (role === 'ji01') {
    // Rol ji01: mantener precisión absoluta (8 decimales)
    const convertedValue = currency === 'USD' ? value * exchangeRate : value;
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      minimumFractionDigits: 0,
      maximumFractionDigits: 8,
    }).format(convertedValue);
  }

  // Formato estándar para usuarios normales
  const convertedValue = currency === 'USD' ? value * exchangeRate : value;
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(convertedValue);
}

// Función auxiliar para convertir USD a COP
function ConvertoUSDToCOP(value: number, exchangeRate: number): string {
  const converted = value * exchangeRate;
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(converted);
}

export function todayLocal(): string {
  const now = new Date();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${m}-${d}`;
}

export function formatDate(date: string | Date | null | undefined): string {
  if (!date) return '-';
  const raw = String(date);
  // Date-only 'YYYY-MM-DD' → build from components (avoids UTC/local off-by-one)
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('es-CO');
  }
  const parsed = new Date(raw);
  return isNaN(parsed.getTime()) ? raw : parsed.toLocaleDateString('es-CO');
}