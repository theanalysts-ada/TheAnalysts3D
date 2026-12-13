// What the reader has done so far in the investigation. Shared by the dossier blocks and the tour.
export const state = { bet: null };

export function setBet(choice) {
  state.bet = choice;
  document.dispatchEvent(new CustomEvent("story:bet", { detail: choice }));
}
