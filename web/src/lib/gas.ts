const GAS_URL = import.meta.env.VITE_GAS_URL as string;

export async function callGas<T = unknown>(action: string, body: Record<string, unknown>, token?: string): Promise<T> {
  if (!GAS_URL) throw new Error('VITE_GAS_URL belum diisi');
  const res = await fetch(GAS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify({ action, userToken: token, ...body })
  });
  const json = await res.json();
  if (!json.ok) throw new Error(json.error || 'GAS error');
  return json.data as T;
}

export function clientSubmissionId(): string {
  return crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + '-' + Math.random().toString(36).slice(2);
}
