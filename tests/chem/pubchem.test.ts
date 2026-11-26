import { describe, expect, it, vi } from "vitest";
import { PubChemClient } from "../../src/chem/pubchem";

const ETHANOL = {
  cids: { IdentifierList: { CID: [702] } },
  properties: {
    PropertyTable: {
      Properties: [{ CID: 702, Title: "Ethanol", IUPACName: "ethanol" }],
    },
  },
  descriptions: {
    InformationList: {
      Information: [
        { CID: 702, Title: "Ethanol" },
        {
          CID: 702,
          Description: "A regulatory note.",
          DescriptionSourceName: "Some Agency",
        },
        {
          CID: 702,
          Description: "Ethanol is a primary alcohol.",
          DescriptionSourceName: "ChEBI",
          DescriptionURL: "https://www.ebi.ac.uk/chebi/",
        },
      ],
    },
  },
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

/** A fetch that answers by URL pattern and records what was asked */
function fakeFetch(routes: Record<string, () => Response>) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    const match = Object.keys(routes).find((pattern) => url.includes(pattern));
    if (!match) {
      throw new Error(`Unexpected request ${url}`);
    }
    return routes[match]!();
  });
}

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, value),
  };
}

const ethanolRoutes = () => ({
  "smiles/CCO/cids": () => json(ETHANOL.cids),
  "cid/702/property": () => json(ETHANOL.properties),
  "cid/702/description": () => json(ETHANOL.descriptions),
});

describe("PubChemClient", () => {
  it("finds a compound with its title, chemical description and links", async () => {
    const client = new PubChemClient(fakeFetch(ethanolRoutes()), null);

    const result = await client.lookup("CCO");

    expect(result).toEqual({
      status: "found",
      compound: {
        cid: 702,
        title: "Ethanol",
        iupacName: "ethanol",
        description: {
          text: "Ethanol is a primary alcohol.",
          source: "ChEBI",
          url: "https://www.ebi.ac.uk/chebi/",
        },
        pageUrl: "https://pubchem.ncbi.nlm.nih.gov/compound/702",
      },
    });
  });

  it("encodes SMILES characters like # in the URL", async () => {
    const fetcher = fakeFetch({
      "smiles/C%23C/cids": () => json({ IdentifierList: { CID: [0] } }),
    });

    await new PubChemClient(fetcher, null).lookup("C#C");

    expect(String(fetcher.mock.calls[0]![0])).toContain(
      "compound/smiles/C%23C/cids/JSON",
    );
  });

  it("reports unknown structures (CID 0) as not found", async () => {
    const client = new PubChemClient(
      fakeFetch({ cids: () => json({ IdentifierList: { CID: [0] } }) }),
      null,
    );

    expect(await client.lookup("CC(C)(C)CCl")).toEqual({ status: "not-found" });
  });

  it("treats a 404 as not found", async () => {
    const client = new PubChemClient(
      fakeFetch({ cids: () => json({ Fault: {} }, 404) }),
      null,
    );

    expect(await client.lookup("CCO")).toEqual({ status: "not-found" });
  });

  it("falls back to the first description and copes with none", async () => {
    const routes = {
      ...ethanolRoutes(),
      "cid/702/description": () =>
        json({
          InformationList: {
            Information: [
              {
                CID: 702,
                Description: "Only one.",
                DescriptionSourceName: "X",
              },
            ],
          },
        }),
    };
    const result = await new PubChemClient(fakeFetch(routes), null).lookup(
      "CCO",
    );
    expect(result.status === "found" && result.compound.description?.text).toBe(
      "Only one.",
    );

    const none = {
      ...ethanolRoutes(),
      "cid/702/description": () => json({}, 404),
    };
    const bare = await new PubChemClient(fakeFetch(none), null).lookup("CCO");
    expect(bare.status === "found" && bare.compound.description).toBeNull();
  });

  it("throws on server errors so the caller can offer a retry", async () => {
    const client = new PubChemClient(
      fakeFetch({ cids: () => json({}, 503) }),
      null,
    );

    await expect(client.lookup("CCO")).rejects.toThrow("503");
  });

  it("caches results in memory", async () => {
    const fetcher = fakeFetch(ethanolRoutes());
    const client = new PubChemClient(fetcher, null);

    await client.lookup("CCO");
    await client.lookup("CCO");

    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("caches results in storage across clients until they expire", async () => {
    const storage = memoryStorage();
    let now = 1_000_000;
    const clock = () => now;
    await new PubChemClient(fakeFetch(ethanolRoutes()), storage, clock).lookup(
      "CCO",
    );

    const offline = vi.fn(() => Promise.reject(new Error("offline")));
    const second = new PubChemClient(offline, storage, clock);
    expect((await second.lookup("CCO")).status).toBe("found");
    expect(offline).not.toHaveBeenCalled();

    now += 31 * 24 * 60 * 60 * 1000;
    const third = new PubChemClient(fakeFetch(ethanolRoutes()), storage, clock);
    await third.lookup("CCO");
    expect(storage.length).toBe(1);
  });

  it("rechecks 'not found' sooner than found compounds", async () => {
    const storage = memoryStorage();
    let now = 0;
    const notFound = fakeFetch({
      cids: () => json({ IdentifierList: { CID: [0] } }),
    });
    await new PubChemClient(notFound, storage, () => now).lookup("CCCl");

    now += 2 * 24 * 60 * 60 * 1000;
    const again = fakeFetch({
      cids: () => json({ IdentifierList: { CID: [0] } }),
    });
    await new PubChemClient(again, storage, () => now).lookup("CCCl");

    expect(again).toHaveBeenCalledTimes(1);
  });

  it("stops when aborted", async () => {
    const controller = new AbortController();
    controller.abort();
    const fetcher = fakeFetch(ethanolRoutes());

    await expect(
      new PubChemClient(fetcher, null).lookup("CCO", controller.signal),
    ).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("spaces requests out to respect the rate limit", async () => {
    const times: number[] = [];
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      times.push(performance.now());
      return ethanolRoutes()[
        Object.keys(ethanolRoutes()).find((k) =>
          String(input).includes(k),
        ) as keyof ReturnType<typeof ethanolRoutes>
      ]();
    });

    await new PubChemClient(fetcher, null).lookup("CCO");

    expect(times).toHaveLength(3);
    expect(times[2]! - times[0]!).toBeGreaterThanOrEqual(400);
  });
});

describe("PubChemClient structure search", () => {
  const BUTANE = {
    PropertyTable: {
      Properties: [{ CID: 7843, SMILES: "CCCC", Title: "Butane" }],
    },
  };

  it("finds the best-known compound with a formula", async () => {
    const fetcher = fakeFetch({ "fastformula/C4H10/": () => json(BUTANE) });
    const client = new PubChemClient(fetcher, null);

    expect(await client.byFormula("C4H10")).toEqual({
      cid: 7843,
      title: "Butane",
      smiles: "CCCC",
    });
    expect(String(fetcher.mock.calls[0]![0])).toContain(
      "/compound/fastformula/C4H10/property/SMILES,Title/JSON?MaxRecords=1",
    );

    await client.byFormula("C4H10");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("finds a compound by name", async () => {
    const fetcher = fakeFetch({
      "name/acetic%20acid/": () =>
        json({
          PropertyTable: {
            Properties: [{ CID: 176, SMILES: "CC(=O)O", Title: "Acetic Acid" }],
          },
        }),
    });
    const found = await new PubChemClient(fetcher, null).byName("acetic acid");
    expect(found?.smiles).toBe("CC(=O)O");
  });

  it("is null when nothing matches", async () => {
    const fetcher = fakeFetch({ "name/": () => json({}, 404) });
    expect(await new PubChemClient(fetcher, null).byName("xyzzy")).toBeNull();
  });
});
