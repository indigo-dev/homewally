import type { MealSlot } from './meals';

export interface MealTarget {
  date: Date;
  slot?: MealSlot;
}
let target: MealTarget | undefined;
export function requestMeal(date: Date, slot?: MealSlot) {
  target = { date, slot };
}
export function pendingMeal() {
  return target;
}
export function clearMealRequest() {
  target = undefined;
}

let pendingImportUrl: string | undefined;
let importHandler: ((url: string) => void) | undefined;

export function requestMealImportUrl(url: string): void {
  if (importHandler) importHandler(url);
  else pendingImportUrl = url;
}

export function onMealImportUrl(open: (url: string) => void): () => void {
  importHandler = open;
  if (pendingImportUrl) {
    open(pendingImportUrl);
    pendingImportUrl = undefined;
  }
  return () => {
    if (importHandler === open) importHandler = undefined;
  };
}
