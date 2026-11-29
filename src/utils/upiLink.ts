/** Formats an integer paise amount as a decimal INR amount for UPI. */
export function formatPaiseAsRupees(amountPaise: number): string {
  if (!Number.isSafeInteger(amountPaise) || amountPaise < 0) {
    throw new RangeError('UPI amount must be a nonnegative integer number of paise');
  }
  return `${Math.floor(amountPaise / 100)}.${String(amountPaise % 100).padStart(2, '0')}`;
}

/** Creates the standard UPI intent URI for a KhaataSnap settlement. */
export function createUpiPaymentUri(upiId: string, payeeName: string, amountPaise: number): string {
  if (!upiId.trim()) throw new Error('A payee UPI ID is required');
  if (!payeeName.trim()) throw new Error('A payee name is required');
  const params = [
    ['pa', upiId.trim()],
    ['pn', payeeName.trim()],
    ['am', formatPaiseAsRupees(amountPaise)],
    ['cu', 'INR'],
    ['tn', 'KhaataSnap'],
  ];
  return `upi://pay?${params.map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&')}`;
}
