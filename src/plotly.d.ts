declare module "plotly.js-dist-min" {
  const Plotly: {
    newPlot: (
      root: HTMLElement,
      data: unknown[],
      layout?: unknown,
      config?: unknown,
    ) => Promise<unknown>;
    react: (
      root: HTMLElement,
      data: unknown[],
      layout?: unknown,
      config?: unknown,
    ) => Promise<unknown>;
    purge: (root: HTMLElement) => void;
    relayout: (root: HTMLElement, update: unknown) => Promise<unknown>;
    Plots: { resize: (root: HTMLElement) => void };
  };
  export default Plotly;
}
