/**
 * HTTP helper dùng chung cho các API nhạc công khai.
 * - Giãn cách các request (Deezer giới hạn ~50 request / 5 giây)
 * - Timeout + thử lại 1 lần
 * - Nhận ra lỗi "quota" của Deezer (HTTP 200 nhưng body có { error })
 */

const USER_AGENT = 'MUNICTRIS/1.1 (personal music app; contact: owner)';
const MIN_GAP_MS = 120;

let gate: Promise<void> = Promise.resolve();

/** Mỗi lần gọi sẽ được xếp hàng và cách nhau tối thiểu MIN_GAP_MS. */
function waitForSlot(): Promise<void> {
  const mine = gate.then(() => new Promise<void>((resolve) => setTimeout(resolve, MIN_GAP_MS)));
  gate = mine;
  return mine;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class UpstreamError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'UpstreamError';
  }
}

export interface FetchJsonOptions {
  timeoutMs?: number;
  retries?: number;
  headers?: Record<string, string>;
}

export async function fetchJson<T = any>(url: string, options: FetchJsonOptions = {}): Promise<T> {
  const { timeoutMs = 8000, retries = 1, headers = {} } = options;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    await waitForSlot();
    try {
      const resp = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json', ...headers },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (resp.status === 429 || resp.status >= 500) {
        throw new UpstreamError(`HTTP ${resp.status} từ ${new URL(url).host}`, resp.status);
      }
      if (!resp.ok) {
        // 4xx khác: không thử lại
        throw Object.assign(new UpstreamError(`HTTP ${resp.status} từ ${new URL(url).host}`, resp.status), {
          noRetry: true,
        });
      }
      const data = (await resp.json()) as any;
      if (data && typeof data === 'object' && data.error && !Array.isArray(data)) {
        const code = Number(data.error.code);
        const message = String(data.error.message || data.error.type || 'API error');
        // Deezer code 4 = quota limit exceeded -> chờ rồi thử lại
        if (code === 4 && attempt < retries) {
          await sleep(1500);
          continue;
        }
        throw Object.assign(new UpstreamError(`API: ${message}`, code), { noRetry: code !== 4 });
      }
      return data as T;
    } catch (err) {
      lastError = err;
      if ((err as any)?.noRetry) break;
      if (attempt < retries) await sleep(400);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

/** Chạy `fn` trên từng phần tử với tối đa `limit` tác vụ song song. */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      results[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return results;
}

/** Bỏ dấu tiếng Việt + ký tự đặc biệt, để so khớp tên bài hát / nghệ sĩ. */
export function normalizeText(input: string): string {
  return String(input || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, ' ') // bỏ "(feat. ...)", "[Remix]"
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
