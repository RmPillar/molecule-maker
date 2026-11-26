import { centred, centroid, type Layout } from "./layout";
import { add, sub, vec3, type Vec3 } from "./vec";

/**
 * Rotates `moving` to best overlay `reference` on the atoms they share
 * (least-squares, Horn's quaternion method), then centres it. Keeps the
 * molecule from spinning when switching layouts or re-optimising after an
 * edit. With fewer than three shared atoms there's no stable rotation, so
 * it is only centred.
 */
export function alignTo(moving: Layout, reference: Layout): Layout {
  const shared = [...moving.keys()].filter((id) => reference.has(id));
  if (shared.length < 3) {
    return centred(moving);
  }

  const movingCentre = centroid(shared.map((id) => moving.get(id)!));
  const referenceCentre = centroid(shared.map((id) => reference.get(id)!));

  // Cross-covariance S[i][j] = Σ moving_i · reference_j
  const S = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (const id of shared) {
    const m = sub(moving.get(id)!, movingCentre);
    const r = sub(reference.get(id)!, referenceCentre);
    const mv = [m.x, m.y, m.z];
    const rv = [r.x, r.y, r.z];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        S[i]![j]! += mv[i]! * rv[j]!;
      }
    }
  }

  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = S as [
    [number, number, number],
    [number, number, number],
    [number, number, number],
  ];
  // The best rotation is the eigenvector of N with the largest eigenvalue
  const N = [
    [xx + yy + zz, yz - zy, zx - xz, xy - yx],
    [yz - zy, xx - yy - zz, xy + yx, zx + xz],
    [zx - xz, xy + yx, -xx + yy - zz, yz + zy],
    [xy - yx, zx + xz, yz + zy, -xx - yy + zz],
  ];
  const [w = 1, x = 0, y = 0, z = 0] = largestEigenvector(N);
  const rotate = quaternionRotation(w, x, y, z);

  const aligned: Layout = new Map();
  for (const [id, p] of moving) {
    aligned.set(id, add(rotate(sub(p, movingCentre)), referenceCentre));
  }
  return centred(aligned);
}

/**
 * `alignTo` for layouts in the XY plane: turns `moving` within the plane,
 * mirrored if that fits better, to best overlay `reference` on the atoms
 * they share, then centres it. Keeps a flat drawing steady when an edit
 * redraws it, without tipping it out of the plane.
 */
export function alignFlat(moving: Layout, reference: Layout): Layout {
  const shared = [...moving.keys()].filter((id) => reference.has(id));
  if (shared.length < 2) {
    return centred(moving);
  }
  const movingCentre = centroid(shared.map((id) => moving.get(id)!));
  const referenceCentre = centroid(shared.map((id) => reference.get(id)!));

  // The best turn for each handedness (2D Procrustes): its angle comes from
  // the summed dot and cross products, and its fit from their length
  const fit = (mirror: number) => {
    let dot = 0;
    let cross = 0;
    for (const id of shared) {
      const m = sub(moving.get(id)!, movingCentre);
      const r = sub(reference.get(id)!, referenceCentre);
      dot += mirror * m.x * r.x + m.y * r.y;
      cross += mirror * m.x * r.y - m.y * r.x;
    }
    return {
      mirror,
      angle: Math.atan2(cross, dot),
      score: Math.hypot(dot, cross),
    };
  };
  const plain = fit(1);
  const mirrored = fit(-1);
  // Ties (a straight chain) keep the drawing as it is
  const best = mirrored.score > plain.score + 1e-9 ? mirrored : plain;
  const cos = Math.cos(best.angle);
  const sin = Math.sin(best.angle);

  const aligned: Layout = new Map();
  for (const [id, p] of moving) {
    const { x, y, z } = sub(p, movingCentre);
    const mx = best.mirror * x;
    aligned.set(
      id,
      add(vec3(mx * cos - y * sin, mx * sin + y * cos, z), referenceCentre),
    );
  }
  return centred(aligned);
}

function quaternionRotation(w: number, x: number, y: number, z: number) {
  return (p: Vec3): Vec3 =>
    vec3(
      (w * w + x * x - y * y - z * z) * p.x +
        2 * (x * y - w * z) * p.y +
        2 * (x * z + w * y) * p.z,
      2 * (x * y + w * z) * p.x +
        (w * w - x * x + y * y - z * z) * p.y +
        2 * (y * z - w * x) * p.z,
      2 * (x * z - w * y) * p.x +
        2 * (y * z + w * x) * p.y +
        (w * w - x * x - y * y + z * z) * p.z,
    );
}

/** Cyclic Jacobi eigen-decomposition of a small symmetric matrix */
export function largestEigenvector(matrix: number[][]): number[] {
  const n = matrix.length;
  const a = matrix.map((row) => [...row]);
  const v = a.map((_, i) => a.map((__, j): number => (i === j ? 1 : 0)));

  for (let sweep = 0; sweep < 50; sweep++) {
    let offDiagonal = 0;
    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        offDiagonal += a[p]![q]! ** 2;
      }
    }
    if (offDiagonal < 1e-20) {
      break;
    }

    for (let p = 0; p < n; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = a[p]![q]!;
        if (Math.abs(apq) < 1e-15) {
          continue;
        }
        const theta = (a[q]![q]! - a[p]![p]!) / (2 * apq);
        const t =
          Math.sign(theta || 1) /
          (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;

        for (let k = 0; k < n; k++) {
          const akp = a[k]![p]!;
          const akq = a[k]![q]!;
          a[k]![p] = c * akp - s * akq;
          a[k]![q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = a[p]![k]!;
          const aqk = a[q]![k]!;
          a[p]![k] = c * apk - s * aqk;
          a[q]![k] = s * apk + c * aqk;
        }
        for (let k = 0; k < n; k++) {
          const vkp = v[k]![p]!;
          const vkq = v[k]![q]!;
          v[k]![p] = c * vkp - s * vkq;
          v[k]![q] = s * vkp + c * vkq;
        }
      }
    }
  }

  let best = 0;
  for (let i = 1; i < n; i++) {
    if (a[i]![i]! > a[best]![best]!) {
      best = i;
    }
  }
  return v.map((row) => row[best]!);
}
