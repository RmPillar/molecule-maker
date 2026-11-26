/// <reference lib="webworker" />
import * as OCL from "openchemlib";
// MMFF94 parameter tables, fetched once on first use
import resourcesUrl from "../../node_modules/openchemlib/dist/resources.json?url";
import {
  canonicalSmiles,
  flatLayout,
  moleculeFromSmiles,
  realisticLayout,
  stereoAnalysis,
  structureDiagram,
  structureDiagramFromSmiles,
} from "./chemistry";
import type { ChemRequest, ChemResponse } from "./protocol";

const ready = OCL.Resources.registerFromUrl(resourcesUrl);

self.onmessage = async ({ data: request }: MessageEvent<ChemRequest>) => {
  let response: ChemResponse;
  try {
    await ready;
    if (request.type === "smiles") {
      response = {
        id: request.id,
        ok: true,
        result: canonicalSmiles(OCL, request.molecule),
      };
    } else if (request.type === "parse") {
      response = {
        id: request.id,
        ok: true,
        result: moleculeFromSmiles(OCL, request.smiles),
      };
    } else if (request.type === "stereo") {
      response = {
        id: request.id,
        ok: true,
        result: stereoAnalysis(OCL, request.molecule),
      };
    } else if (request.type === "smilesDiagram") {
      response = {
        id: request.id,
        ok: true,
        result: structureDiagramFromSmiles(OCL, request.smiles),
      };
    } else if (request.type === "diagram") {
      response = {
        id: request.id,
        ok: true,
        result: structureDiagram(OCL, request.molecule),
      };
    } else if (request.type === "flat") {
      const layout = flatLayout(OCL, request.molecule);
      response = {
        id: request.id,
        ok: true,
        result: layout ? [...layout] : null,
      };
    } else {
      const layout = realisticLayout(OCL, request.molecule);
      response = {
        id: request.id,
        ok: true,
        result: layout ? [...layout] : null,
      };
    }
  } catch (error) {
    response = {
      id: request.id,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
  self.postMessage(response);
};
