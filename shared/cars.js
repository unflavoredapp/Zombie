// The cars that stand in the streets of a match's map: which models there are (client/models/cars, drawn by client/render/parked.js) and what of each
// stops a body and a shot, as it is drawn. Front to -z.
//   solid: [half its width, from, to (m up), from, to (m along)]
export const CARS = {
  pickup: [[0.96, 0.3, 1.12, -2.68, -1.1], [0.92, 0.3, 1.7, -1.1, 0.72], [0.96, 0.3, 1.1, 0.72, 2.68]],
  coupe: [[0.86, 0.2, 0.84, -2.28, -1.1], [0.86, 0.2, 0.95, -1.1, 2.28], [0.72, 0.95, 1.3, -0.45, 1.15]],
  charger_ev: [[0.92, 0.2, 0.98, -2.52, 2.5], [0.76, 0.98, 1.4, -0.6, 1.45]],
  saloon: [[0.93, 0.2, 0.93, -2.65, 2.62], [0.76, 0.93, 1.45, -0.6, 1.4]],
  suv_a: [[0.95, 0.25, 1.15, -2.5, 2.5], [0.84, 1.15, 1.7, -0.75, 2.3]],
};
// what they are painted, dust and all
export const PAINTS = { white: [0.62, 0.59, 0.52], sand: [0.52, 0.43, 0.28], blue: [0.1, 0.18, 0.27], red: [0.36, 0.07, 0.05], green: [0.13, 0.2, 0.12], grey: [0.2, 0.2, 0.19], black: [0.05, 0.05, 0.05] };
