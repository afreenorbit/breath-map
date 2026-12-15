/**
 * A small REST client for Adaption's Adaptive Data and AutoScientist APIs
 * (https://docs.adaptionlabs.ai/api). Plain fetch with a Bearer key, so the Node app needs no Python SDK.
 *
 * Every path and field below is the one the API reference documents; the comment on each
 * method names its reference page under /api/resources/.
 */
import { createHash } from 'node:crypto';

export type DatasetStatus = 'pending' | 'running' | 'awaiting_input' | 'succeeded' | 'failed';
export type RunStatus = 'pending' | 'running' | 'succeeded' | 'failed' | 'cancelled';

export interface StatusResponse {
  dataset_id: string;
  status: DatasetStatus;
  row_count?: number | null;
  progress?: { percent?: number | null; processed_rows?: number | null; total_rows?: number | null } | null;
  error_data?: { message?: string | null; code?: string | null } | null;
}

export interface InventRequest {
  name?: string;
  training_type?: 'instruction_dataset' | 'preference_pairs';
  domains?: string[];
  subdomains?: string[];
  rows: number;
  translate?: { languages: string[]; sample_rate: number };
  dataset_prompt?: string;
  estimate?: boolean;
  idempotency_key?: string;
}

export interface InventResponse {
  estimate: boolean;
  id?: string | null;
  name: string;
  rows?: number | null;
  status?: DatasetStatus | null;
  estimated_credits: number;
  available_credits: number;
  constraints_status?: 'applied' | 'none' | 'failed' | null;
}

export interface ColumnMapping { prompt: string; completion?: string; chosen?: string; rejected?: string }

export interface AutoscientistRequest {
  dataset_id: string;
  model?: string;
  training_method?: 'instruction' | 'alignment';
  data_format?: 'chat' | 'instruction';
  column_mapping?: ColumnMapping;
  augmentation_domain_rows?: number;
  augmentation_general_rows?: number;
  idempotency_key?: string;
  max_iterations?: number;
  target_win_rate?: number;
}

export interface AutoscientistRun {
  id: string;
  dataset_id?: string | null;
  model?: string | null;
  status: RunStatus;
  iterations_completed: number;
  max_iterations: number;
  target_win_rate: number;
  best_win_rate?: number | null;
  training_method: 'instruction' | 'alignment';
  download_available: boolean;
  error?: string | null;
}

export interface TrainingModel { id: string; display_name: string; model_size?: string | null; methods: string[]; training_types: string[] }

export class AdaptionError extends Error {
  constructor(public status: number, message: string) { super(message); this.name = 'AdaptionError'; }
}

/** Gateway errors the SDK also retries while polling (502, 503, 504). */
const TRANSIENT = new Set([502, 503, 504]);

export class AdaptionApi {
  /** `base` ends in /api/v1, e.g. https://api.prod.adaptionlabs.ai/api/v1 (the SDK's default host). */
  constructor(private key: string, private base: string, private fetchImpl: typeof fetch = fetch) {
    if (!key) throw new Error('ADAPTION_KEY is not set. Put it in .env (never in code or chat).');
    this.base = base.replace(/\/+$/, '');
  }

  private async call<T>(method: string, path: string, body?: unknown, accept = 'application/json'): Promise<T> {
    const res = await this.fetchImpl(`${this.base}${path}`, {
      method,
      headers: { Authorization: `Bearer ${this.key}`, accept, ...(body !== undefined ? { 'content-type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new AdaptionError(res.status, `Adaption ${method} ${path} → ${res.status}: ${(await res.text()).slice(0, 400)}`);
    if (accept !== 'application/json') return Buffer.from(await res.arrayBuffer()) as T;
    return (await res.json()) as T;
  }

  // ---- Adaptive Data ----

  /** datasets/methods/create: a dataset whose file we upload ourselves. `raw` mode keeps our rows as they are. */
  createUpload(name: string, column_mapping: ColumnMapping) {
    return this.call<{ dataset_id: string; status: string; upload_instructions?: { url: string; method: string; s3_key: string } | null }>(
      'POST', '/datasets', { source: { name, file_format: 'jsonl', processing_mode: 'raw', column_mapping } });
  }

  /** PUT to the pre-signed URL (no auth header; an explicit Content-Length, since presigned PUTs reject chunked bodies). */
  async putFile(url: string, bytes: Buffer) {
    for (let attempt = 1; ; attempt++) {
      const res = await this.fetchImpl(url, { method: 'PUT', body: new Uint8Array(bytes), headers: { 'content-length': String(bytes.length) } });
      if (res.ok) return;
      if (attempt >= 3 || res.status < 500) throw new AdaptionError(res.status, `Upload PUT → ${res.status}`);
      await sleep(1000 * 2 ** (attempt - 1));
    }
  }

  /** datasets/subresources/upload/methods/complete_by_id */
  completeUpload(datasetId: string, bytes: Buffer) {
    return this.call<{ dataset_id: string; status: string }>('POST', `/datasets/${enc(datasetId)}/upload/complete`, {
      file_size_bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'),
    });
  }

  /** create + PUT + complete, as the SDK's upload_file helper does. */
  async uploadJsonl(name: string, jsonl: string, mapping: ColumnMapping) {
    const bytes = Buffer.from(jsonl, 'utf8');
    const created = await this.createUpload(name, mapping);
    if (!created.upload_instructions?.url) throw new Error('Adaption did not return upload instructions for the file.');
    try {
      await this.putFile(created.upload_instructions.url, bytes);
    } catch (err) {
      // Otherwise the dataset waits in `pending` forever with no file.
      await this.call('DELETE', `/datasets/${enc(created.dataset_id)}`).catch(() => undefined);
      throw err;
    }
    return this.completeUpload(created.dataset_id, bytes);
  }

  /** datasets/methods/get_status */
  status(datasetId: string) { return this.call<StatusResponse>('GET', `/datasets/${enc(datasetId)}/status`); }

  /** datasets/methods/invent. With estimate: true it prices the request and creates nothing. */
  invent(req: InventRequest) { return this.call<InventResponse>('POST', '/datasets/invent', req); }

  /** datasets/methods/invent_domains */
  inventDomains() { return this.call<{ domains: { code: string; title: string; subdomains: { code: string; title: string }[] }[] }>('GET', '/datasets/invent/domains'); }

  /** datasets/methods/download: the processed rows, as UTF-8 JSONL. */
  async downloadJsonl(datasetId: string): Promise<string> {
    const buf = await this.call<Buffer>('GET', `/datasets/${enc(datasetId)}/download?fileFormat=jsonl`, undefined, 'application/octet-stream');
    return buf.toString('utf8');
  }

  /** Polls get_status until succeeded / failed / awaiting_input, backing off from 2 s to 30 s like the SDK. */
  async waitDataset(datasetId: string, opts: WaitOpts = {}): Promise<StatusResponse> {
    return poll(() => this.status(datasetId), (s) => ['succeeded', 'failed', 'awaiting_input'].includes(s.status) || (s.status !== 'running' && s.status !== 'pending' && s.row_count != null), opts, 2000, 30000);
  }

  // ---- AutoScientist ----

  /** autoscientist/methods/list_models */
  trainingModels() { return this.call<{ models: TrainingModel[] }>('GET', '/autoscientist/models'); }

  /** autoscientist/methods/recommend_hyperparams: free, launches nothing. */
  recommend(dataset_id: string, model?: string, augmentation_domain_rows?: number) {
    return this.call<{ model: string; hyperparams: Record<string, unknown> }>('POST', '/autoscientist/recommend-hyperparams', {
      dataset_id, ...(model ? { model } : {}), ...(augmentation_domain_rows ? { augmentation_domain_rows } : {}),
    });
  }

  /** autoscientist/methods/create: starts training. There is no estimate mode for this call. */
  train(req: AutoscientistRequest) { return this.call<AutoscientistRun>('POST', '/autoscientist', req); }

  /** autoscientist/methods/get */
  run(id: string) { return this.call<AutoscientistRun>('GET', `/autoscientist/${enc(id)}`); }

  /** autoscientist/methods/download: a .tgz of the best iteration's checkpoint (a LoRA adapter for LoRA runs). */
  downloadModel(id: string) { return this.call<Buffer>('GET', `/autoscientist/${enc(id)}/download`, undefined, 'application/octet-stream'); }

  /** Polls the run from 10 s to 60 s, like the SDK's training poller. */
  waitRun(id: string, opts: WaitOpts = {}) {
    return poll(() => this.run(id), (r) => ['succeeded', 'failed', 'cancelled'].includes(r.status), opts, 10000, 60000);
  }
}

export interface WaitOpts { timeoutMs?: number; onTick?: (s: unknown) => void; intervalMs?: number }

async function poll<T>(get: () => Promise<T>, done: (t: T) => boolean, opts: WaitOpts, first: number, max: number): Promise<T> {
  const until = Date.now() + (opts.timeoutMs ?? 4 * 3600_000);
  let wait = opts.intervalMs ?? first;
  for (;;) {
    let t: T | undefined;
    try { t = await get(); } catch (err) {
      // A dropped connection ("fetch failed") is as passing as a 503: the job keeps running on Adaption's side.
      const network = err instanceof TypeError && /fetch failed|network|ECONNRESET|ETIMEDOUT|ENOTFOUND/i.test(`${err.message} ${(err as { cause?: { code?: string } }).cause?.code ?? ''}`);
      if (!network && !(err instanceof AdaptionError && TRANSIENT.has(err.status))) throw err;
    }
    if (t !== undefined) {
      opts.onTick?.(t);
      if (done(t)) return t;
    }
    if (Date.now() > until) throw new Error('Timed out waiting for Adaption; the job keeps running, so run the same command again later.');
    await sleep(wait);
    wait = opts.intervalMs ?? Math.min(wait * 2, max);
  }
}

const enc = encodeURIComponent;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
