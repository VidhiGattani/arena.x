import { z } from "zod";

export const routeGraph = z
  .object({
    nodes: z.record(z.string(), z.string().min(1)),
    edges: z.array(
      z.object({
        from: z.string(),
        to: z.string(),
        metres: z.number().positive(),
        kind: z.enum(["level", "stairs", "ramp", "lift"]),
        instruction: z.string().min(1),
      }),
    ),
    gates: z.record(z.string(), z.string()),
    rows: z.record(z.string(), z.record(z.string(), z.string())),
    illustrative: z.boolean().optional(),
  })
  .refine((g) =>
    [
      ...g.edges.flatMap((e) => [e.from, e.to]),
      ...Object.values(g.gates),
      ...Object.values(g.rows).flatMap(Object.values),
    ].every((key) => Object.hasOwn(g.nodes, key)),
  );
type Graph = z.infer<typeof routeGraph>;

export function findRoute(
  graph: Graph,
  start: string,
  end: string,
  stepFree: boolean,
) {
  const distance = new Map([[start, 0]]);
  const paths = new Map<string, Graph["edges"]>([[start, []]]);
  const visited = new Set<string>();
  while (true) {
    let next: string | undefined,
      min = Infinity;
    for (const [key, metres] of distance)
      if (!visited.has(key) && metres < min) {
        next = key;
        min = metres;
      }
    if (next === undefined) return null;
    if (next === end) return { metres: min, steps: paths.get(end)! };
    visited.add(next);
    for (const edge of graph.edges) {
      if (edge.from !== next || (stepFree && edge.kind === "stairs")) continue;
      const proposed = min + edge.metres;
      if (proposed < (distance.get(edge.to) ?? Infinity)) {
        distance.set(edge.to, proposed);
        paths.set(edge.to, [...paths.get(next)!, edge]);
      }
    }
  }
}
