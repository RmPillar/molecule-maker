import { safeLocalStorage } from "../storage";

const API = "https://pubchem.ncbi.nlm.nih.gov/rest/pug";
const PAGE = "https://pubchem.ncbi.nlm.nih.gov/compound";

/** What we show about a compound PubChem knows */
export interface Compound {
  readonly cid: number;
  /** PubChem's display name, usually the common name ("Toluene") */
  readonly title: string;
  readonly iupacName: string | null;
  readonly description: {
    readonly text: string;
    readonly source: string;
    readonly url: string | null;
  } | null;
  readonly pageUrl: string;
}

/** A compound found by formula or name, with the structure to build */
export interface FoundStructure {
  readonly cid: number;
  readonly title: string;
  readonly smiles: string;
}

export type LookupResult =
  | { readonly status: "found"; readonly compound: Compound }
  | { readonly status: "not-found" };

// PubChem asks for no more than 5 requests per second
const MIN_REQUEST_GAP_MS = 220;
const STORAGE_PREFIX = "pubchem:v1:";
const FOUND_TTL_MS = 30 * 24 * 60 * 60 * 1000;
// Structures can be added to PubChem, so "not found" is rechecked sooner
const NOT_FOUND_TTL_MS = 24 * 60 * 60 * 1000;
// Plain chemical summaries are the most useful descriptions
const PREFERRED_SOURCES = ["ChEBI", "LOTUS", "NCI Thesaurus"];

interface Stored {
  readonly savedAt: number;
  readonly result: LookupResult;
}

/**
 * Looks compounds up on PubChem by SMILES, and finds structures by formula
 * or name. Results are cached in memory
 * and in localStorage (when available), and requests are spaced out to
 * respect PubChem's rate limit.
 */
export class PubChemClient {
  private memory = new Map<string, LookupResult>();
  private structures = new Map<string, FoundStructure | null>();
  private lastRequest = Promise.resolve(0);

  constructor(
    private fetcher: typeof fetch = (...args) => fetch(...args),
    private storage: Storage | null = safeLocalStorage(),
    private now: () => number = Date.now,
  ) {}

  async lookup(smiles: string, signal?: AbortSignal): Promise<LookupResult> {
    const cached = this.memory.get(smiles) ?? this.readStorage(smiles);
    if (cached) {
      this.memory.set(smiles, cached);
      return cached;
    }

    const cid = await this.findCid(smiles, signal);
    const result: LookupResult =
      cid === null
        ? { status: "not-found" }
        : { status: "found", compound: await this.compound(cid, signal) };

    this.memory.set(smiles, result);
    this.writeStorage(smiles, result);
    return result;
  }

  /**
   * The best-known compound with a molecular formula ("C4H10" gives
   * butane): PubChem lists the most referenced first. Null if none.
   */
  byFormula(
    formula: string,
    signal?: AbortSignal,
  ): Promise<FoundStructure | null> {
    return this.structure(
      `compound/fastformula/${encodeURIComponent(formula)}`,
      signal,
    );
  }

  /** A compound by name ("aspirin"), or null if PubChem doesn't know it */
  byName(name: string, signal?: AbortSignal): Promise<FoundStructure | null> {
    return this.structure(`compound/name/${encodeURIComponent(name)}`, signal);
  }

  private async structure(
    search: string,
    signal?: AbortSignal,
  ): Promise<FoundStructure | null> {
    const cached = this.structures.get(search);
    if (cached !== undefined) {
      return cached;
    }
    const data = await this.get<{
      PropertyTable: {
        Properties: { CID: number; Title?: string; SMILES?: string }[];
      };
    }>(`${search}/property/SMILES,Title/JSON?MaxRecords=1`, signal);
    const found = data?.PropertyTable.Properties[0];
    const result =
      found?.SMILES && found.CID
        ? {
            cid: found.CID,
            title: found.Title ?? `CID ${found.CID}`,
            smiles: found.SMILES,
          }
        : null;
    this.structures.set(search, result);
    return result;
  }

  private async findCid(
    smiles: string,
    signal?: AbortSignal,
  ): Promise<number | null> {
    const data = await this.get<{ IdentifierList: { CID: number[] } }>(
      `compound/smiles/${encodeURIComponent(smiles)}/cids/JSON`,
      signal,
    );
    const cid = data?.IdentifierList.CID[0];
    // Unknown structures come back as CID 0
    return cid ? cid : null;
  }

  private async compound(cid: number, signal?: AbortSignal): Promise<Compound> {
    const [properties, descriptions] = await Promise.all([
      this.get<{
        PropertyTable: { Properties: { Title?: string; IUPACName?: string }[] };
      }>(`compound/cid/${cid}/property/Title,IUPACName/JSON`, signal),
      this.get<{
        InformationList: {
          Information: {
            Description?: string;
            DescriptionSourceName?: string;
            DescriptionURL?: string;
          }[];
        };
      }>(`compound/cid/${cid}/description/JSON`, signal),
    ]);

    const property = properties?.PropertyTable.Properties[0];
    const described = (descriptions?.InformationList.Information ?? []).filter(
      (info) => info.Description,
    );
    const best =
      PREFERRED_SOURCES.map((source) =>
        described.find((info) => info.DescriptionSourceName?.includes(source)),
      ).find(Boolean) ?? described[0];

    return {
      cid,
      title: property?.Title ?? `CID ${cid}`,
      iupacName: property?.IUPACName ?? null,
      description: best
        ? {
            text: best.Description!,
            source: best.DescriptionSourceName ?? "PubChem",
            url: best.DescriptionURL ?? null,
          }
        : null,
      pageUrl: `${PAGE}/${cid}`,
    };
  }

  /** GETs JSON, waiting for a slot under the rate limit; null on 404 */
  private async get<T>(path: string, signal?: AbortSignal): Promise<T | null> {
    const slot = this.lastRequest.then(async (previous) => {
      const wait = previous + MIN_REQUEST_GAP_MS - this.now();
      if (wait > 0) {
        await new Promise((resolve) => setTimeout(resolve, wait));
      }
      return this.now();
    });
    this.lastRequest = slot;
    await slot;
    signal?.throwIfAborted();

    const response = await this.fetcher(`${API}/${path}`, { signal });
    if (response.status === 404) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`PubChem responded ${response.status}`);
    }
    return (await response.json()) as T;
  }

  private readStorage(smiles: string): LookupResult | null {
    try {
      const raw = this.storage?.getItem(STORAGE_PREFIX + smiles);
      if (!raw) {
        return null;
      }
      const { savedAt, result } = JSON.parse(raw) as Stored;
      const ttl = result.status === "found" ? FOUND_TTL_MS : NOT_FOUND_TTL_MS;
      return this.now() - savedAt < ttl ? result : null;
    } catch {
      return null;
    }
  }

  private writeStorage(smiles: string, result: LookupResult) {
    try {
      const stored: Stored = { savedAt: this.now(), result };
      this.storage?.setItem(STORAGE_PREFIX + smiles, JSON.stringify(stored));
    } catch {
      // Storage full or blocked: the in-memory cache still works
    }
  }
}
